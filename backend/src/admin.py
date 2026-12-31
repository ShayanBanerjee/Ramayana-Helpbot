import csv
import io
import json
import re
import time
from collections import Counter
from datetime import datetime, timedelta

from flask import Blueprint, Response, abort, current_app, jsonify, request, send_file, url_for
from flask_login import current_user
from sqlalchemy import case, func, or_

from src import accounts, billing, discounts, finance, gate, plans, roles, site_settings, upkeep
from src.extensions import db, oauth
from src.llm import settings as llm_settings
from src.models import (
    CachedAnswer, Discount, Event, Feedback, GuestSession, Message, Payment, Restriction, User, Visit, utcnow,
)
from src.permissions import admin_required, power_required, superuser_required
from src.security import body, text
from src.superuser import superuser_email

admin_bp = Blueprint("admin", __name__)

MAX_DAYS = 365
PAGE_SIZE = 25

# One sitting of one reader. Messages from before conversations existed form one session per reader.
SESSION = (Message.user_id, Message.guest_session_id, Message.conversation_id)


def _owner_ids() -> list:
    """Superusers' accounts, which admins don't see."""
    return [i for (i,) in db.session.query(User.id).filter(or_(User.is_superuser.is_(True), func.lower(User.email) == superuser_email()))]


def _visible(query, column):
    """Leaves superusers out of what an admin is shown."""
    hidden = [] if current_user.is_owner else _owner_ids()
    return query.filter(or_(column.is_(None), column.notin_(hidden))) if hidden else query


def _days() -> int:
    return min(max(request.args.get("days", 30, type=int), 1), MAX_DAYS)


def _meta(raw) -> dict:
    return json.loads(raw) if raw else {}


def _iso(time):
    return time.isoformat() if time else None


def _percentile(values, share):
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(len(ordered) * share))] if ordered else None


def _period(start, end) -> dict:
    """Headline numbers for one stretch of time, so two stretches can be compared."""
    def within(column):
        return (column >= start) & (column < end)

    questions, sessions, readers = 0, set(), set()
    for user_id, guest_id, conversation, n in db.session.query(*SESSION, func.count()).filter(
        Message.role == "user", within(Message.created_at)
    ).group_by(*SESSION):
        questions += n
        sessions.add((user_id, guest_id, conversation))
        readers.add((user_id, guest_id))
    ratings = dict(db.session.query(Feedback.rating, func.count()).filter(within(Feedback.created_at)).group_by(Feedback.rating))
    up, down = ratings.get("up", 0), ratings.get("down", 0)
    return {
        "questions": questions,
        "sessions": len(sessions),
        "readers": len(readers),
        "questions_per_session": round(questions / len(sessions), 1) if sessions else 0,
        "signups": User.query.filter(within(User.created_at)).count(),
        "feedback_up": up,
        "feedback_down": down,
        "satisfaction": round(up / (up + down), 3) if up + down else None,
    }


@admin_bp.get("/stats")
@power_required("insights")
def stats():
    """Everything on the dashboard's overview, for the last `days` days (default 30)."""
    days, keep = _days(), current_app.config["STATS_CACHE_SECONDS"]
    ready = current_app.extensions.setdefault("stats", {})
    made, found = ready.get(days, (0, None))
    if found is None or time.monotonic() - made > keep:
        found = _stats(days)
        ready[days] = (time.monotonic(), found)
    if "conversations" not in current_user.powers:
        found = {**found, "top_questions": []}
    return jsonify(found)


def _stats(days) -> dict:
    # Naive UTC throughout: created_at comes from SQLite's CURRENT_TIMESTAMP, which is naive.
    now = datetime.utcnow()
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start = midnight - timedelta(days=days - 1)
    end = now + timedelta(days=1)

    by_day = {(start + timedelta(days=i)).strftime("%Y-%m-%d"): 0 for i in range(days)}
    signups_by_day = dict(by_day)
    by_week_hour = [0] * 168  # from Monday 00:00 UTC; the browser shifts it to the viewer's clock
    readers_by_day, sessions_by_day = ({day: set() for day in by_day} for _ in range(2))
    asked = Counter()
    wording = {}
    for content, created, user_id, guest_id, conversation in db.session.query(
        Message.content, Message.created_at, *SESSION
    ).filter(Message.role == "user", Message.created_at >= start):
        day = created.strftime("%Y-%m-%d")
        by_day[day] += 1
        readers_by_day[day].add((user_id, guest_id))
        sessions_by_day[day].add((user_id, guest_id, conversation))
        by_week_hour[created.weekday() * 24 + created.hour] += 1
        key = re.sub(r"\W+", " ", content.lower()).strip()
        asked[key] += 1
        wording.setdefault(key, content.strip()[:200])
    for (created,) in db.session.query(User.created_at).filter(User.created_at >= start):
        signups_by_day[created.strftime("%Y-%m-%d")] += 1

    # What the pipeline recorded about each answer (Message.meta_json) can't be queried in SQL.
    intents, guides, voices, modes, books, models = (Counter() for _ in range(6))
    seconds, tokens, answers, quotes, misquotes = [], 0, 0, 0, 0
    older = []  # from before the books were noted beside the answer
    for message_id, raw_meta in db.session.query(Message.id, Message.meta_json).filter(
        Message.role == "assistant", Message.created_at >= start
    ).yield_per(500):
        meta = _meta(raw_meta)
        answers += 1
        intents[meta.get("intent", "unknown")] += 1
        if meta.get("agent"):
            guides[meta["agent"]] += 1
        if meta.get("persona"):
            voices[meta["persona"]] += 1
        if meta.get("intent") == "ramayana":
            council = meta.get("council")
            modes["Full Sabha" if council and len(council) > 3 else "Council" if council
                  else "Character" if meta.get("persona") else "Single guide"] += 1
        if meta.get("model"):
            models[meta["model"]] += 1
        if meta.get("seconds") is not None and meta.get("intent") == "ramayana":
            seconds.append(meta["seconds"])
        tokens += (meta.get("tokens") or {}).get("total_tokens", 0)
        checked = meta.get("quotes") or {}
        quotes += checked.get("checked", 0)
        misquotes += len(checked.get("missing", []))
        if "books" in meta:
            books.update(meta["books"])
        elif meta.get("intent") == "ramayana":
            older.append(message_id)
    for at in range(0, len(older), 500):
        for (raw_sources,) in db.session.query(Message.sources_json).filter(Message.id.in_(older[at:at + 500])):
            books.update({s.get("source_file") for s in json.loads(raw_sources or "[]")})

    def ranked(counter, n=12):
        return [{"name": name, "count": count} for name, count in counter.most_common(n) if name]

    current = _period(start, end)
    guests = GuestSession.query.filter(GuestSession.created_at >= start)
    guest_total = guests.count()
    claimed = guests.filter(GuestSession.claimed_by_user_id.isnot(None)).count()

    return {
        "days": days,
        "current": current,
        "previous": _period(start - timedelta(days=days), start),
        "users_total": User.query.count(),
        "guests": {
            "total": guest_total,
            "reached_limit": guests.filter(GuestSession.message_count >= site_settings.get("guest_limit")).count(),
            "signed_up": claimed,
        },
        "questions_by_day": by_day,
        "signups_by_day": signups_by_day,
        "readers_by_day": {day: len(who) for day, who in readers_by_day.items()},
        "sessions_by_day": {day: len(which) for day, which in sessions_by_day.items()},
        "questions_by_week_hour": by_week_hour,
        "answers": answers,
        # An answer that failed, or that is still being written.
        "unanswered": max(0, current["questions"] - answers),
        "seconds": {"median": _percentile(seconds, 0.5), "p95": _percentile(seconds, 0.95)},
        "tokens": tokens,
        "quotes": {"checked": quotes, "missing": misquotes},
        "intents": ranked(intents),
        "modes": ranked(modes),
        "guides": ranked(guides),
        "voices": ranked(voices, 16),
        "books": ranked(books),
        "models": ranked(models),
        "failed": Event.query.filter(Event.kind == "answer_failed", Event.created_at >= start).count(),
        "top_questions": [{"question": wording[key], "count": n} for key, n in asked.most_common(12)],
    }


def _reader(user_id, guest_id, users) -> dict:
    user = users.get(user_id)
    if user:
        return {"name": user.name, "email": user.email, "guest": False}
    return {"name": f"Guest {(guest_id or '?')[:6]}", "email": None, "guest": True}


@admin_bp.get("/sessions")
@power_required("conversations")
def sessions():
    """Sessions, newest first. Query: `days`, `page`, `q` (words in any message), and `show`:
    all | down | up | comments | distress."""
    show, q = request.args.get("show", "all"), (request.args.get("q") or "").strip()
    page = max(request.args.get("page", 1, type=int), 1)
    start = datetime.utcnow() - timedelta(days=_days())

    up = func.sum(case((Feedback.rating == "up", 1), else_=0))
    down = func.sum(case((Feedback.rating == "down", 1), else_=0))
    comments = func.count(Feedback.comment)
    distress = func.sum(case((Message.meta_json.like('%"intent": "distress"%'), 1), else_=0))
    query = db.session.query(
        *SESSION, func.min(Message.id), func.min(Message.created_at), func.max(Message.created_at),
        func.sum(case((Message.role == "user", 1), else_=0)), up, down, comments, distress,
    ).outerjoin(Feedback, Feedback.message_id == Message.id).group_by(*SESSION).having(func.max(Message.created_at) >= start)
    query = _visible(query, Message.user_id)
    wanted = {"down": down, "up": up, "comments": comments, "distress": distress}.get(show)
    if wanted is not None:
        query = query.having(wanted > 0)
    if q:
        query = query.having(func.sum(case((Message.content.icontains(q, autoescape=True), 1), else_=0)) > 0)
    total = query.count()
    rows = query.order_by(func.max(Message.id).desc()).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE).all()

    users = {u.id: u for u in User.query.filter(User.id.in_([r[0] for r in rows if r[0]]))}
    firsts = {m.id: m.content for m in Message.query.filter(Message.id.in_([r[3] for r in rows]))}
    return jsonify({
        "total": total, "page": page, "pages": max(1, -(-total // PAGE_SIZE)),
        "sessions": [{
            "id": first, "reader": _reader(user_id, guest_id, users), "first_question": firsts[first][:200],
            "started": began.isoformat(), "ended": ended.isoformat(), "questions": questions,
            "up": ups, "down": downs, "comments": notes, "distress": bool(flagged),
        } for user_id, guest_id, _, first, began, ended, questions, ups, downs, notes, flagged in rows],
    })


@admin_bp.get("/sessions/<int:first_message_id>")
@power_required("conversations")
def session_transcript(first_message_id):
    """One session from its first question to its last, with the reader's feedback on each answer."""
    first = db.get_or_404(Message, first_message_id)
    if first.user_id and not current_user.is_owner and first.user_id in _owner_ids():
        abort(404)
    messages = Message.query.filter_by(
        user_id=first.user_id, guest_session_id=first.guest_session_id, conversation_id=first.conversation_id
    ).order_by(Message.created_at.asc(), Message.id.asc())
    users = {first.user_id: db.session.get(User, first.user_id)} if first.user_id else {}
    return jsonify({
        "reader": _reader(first.user_id, first.guest_session_id, users),
        "messages": [m.to_public_dict() for m in messages],
    })


def _cell(value) -> str:
    """Spreadsheets run a cell that starts with one of these as a formula, and readers wrote these."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in "=+-@\t\r" and text else text


@admin_bp.get("/export.csv")
@superuser_required
def export():
    """Every question of the period with its answer and feedback, one row each."""
    start = datetime.utcnow() - timedelta(days=_days())
    messages = Message.query.filter(Message.created_at >= start).order_by(
        *SESSION, Message.created_at, Message.id
    ).all()
    users = {u.id: u for u in User.query}
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["time_utc", "session", "reader", "question", "answer", "kind", "guide", "seconds", "rating", "comment"])
    for i, m in enumerate(messages):
        if m.role != "user":
            continue
        after = messages[i + 1] if i + 1 < len(messages) else None
        key = (m.user_id, m.guest_session_id, m.conversation_id)
        reply = after if after and after.role == "assistant" and key == (
            after.user_id, after.guest_session_id, after.conversation_id) else None
        meta = _meta(reply.meta_json) if reply else {}
        reader = _reader(m.user_id, m.guest_session_id, users)
        writer.writerow([_cell(v) for v in (
            m.created_at.isoformat(), m.conversation_id, reader["email"] or reader["name"], m.content,
            reply.content if reply else "", meta.get("intent"),
            meta.get("persona") or meta.get("agent") or ("council" if meta.get("council") else ""), meta.get("seconds"),
            reply.feedback.rating if reply and reply.feedback else "",
            reply.feedback.comment if reply and reply.feedback else "",
        )])
    accounts.log("export", current_user.email, f"questions of {_days()} days")
    return Response("\ufeff" + out.getvalue(), mimetype="text/csv", headers={
        "Content-Disposition": f"attachment; filename=grantha-questions-{datetime.utcnow():%Y-%m-%d}.csv",
        "Cache-Control": "no-store",
    })


# ---------- settings ----------


def _settings() -> list:
    """All of them for a superuser; the front page's for an admin."""
    return [s for s in site_settings.describe() if current_user.is_owner or s["key"] in roles.STORY_SETTINGS]


def _change(changes: dict) -> dict:
    changed = site_settings.put(changes)
    for key, (old, new) in changed.items():
        accounts.log("setting", current_user.email, f"{site_settings.SETTINGS[key].label}: {old!r} to {new!r}")
    return changed


@admin_bp.get("/settings")
@power_required("stories")
def get_settings():
    return jsonify({"settings": _settings()})


@admin_bp.post("/settings")
@power_required("stories")
def change_settings():
    """`{key: value, ...}`. All of them are saved, or none."""
    changes = body()
    if not current_user.is_owner and set(changes) - set(roles.STORY_SETTINGS):
        return jsonify({"error": "Only a superuser can change that."}), 403
    try:
        _change(changes)
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400
    return jsonify({"settings": _settings()})


# ---------- people ----------


@admin_bp.get("/people")
@power_required("readers")
def people():
    """Accounts, newest first. Query: `q` (name or email), `show`: all | member | pro | active |
    restricted | closed, `page`."""
    page, q, show = max(request.args.get("page", 1, type=int), 1), (request.args.get("q") or "").strip(), request.args.get("show")
    query = _visible(User.query, User.id)
    if q:
        query = query.filter(or_(User.name.icontains(q, autoescape=True), User.email.icontains(q, autoescape=True)))
    now = utcnow()
    wanted = {"pro": User.pro_until > now, "member": or_(User.pro_until.is_(None), User.pro_until <= now), "active": User.last_seen_at > now - timedelta(days=7), "closed": User.disabled.is_(True),
              "restricted": User.restricted_until > now}
    if show in wanted:
        query = query.filter(wanted[show])
    total = query.count()
    found = query.order_by(User.id.desc()).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE).all()
    ids = [u.id for u in found]
    asked = dict(db.session.query(Message.user_id, func.count()).filter(Message.user_id.in_(ids), Message.role == "user").group_by(Message.user_id))
    latest = dict(db.session.query(Message.user_id, func.max(Message.created_at)).filter(Message.user_id.in_(ids)).group_by(Message.user_id))
    return jsonify({"total": total, "page": page, "pages": max(1, -(-total // PAGE_SIZE)), "people": [{
        **{k: v for k, v in u.to_public_dict().items() if k not in ("prefs", "avatar_url", "provider")},
        "closed": bool(u.disabled), "joined": u.created_at.isoformat() if u.created_at else None, "questions": asked.get(u.id, 0),
        "restricted_until": _iso(u.restricted_until) if u.is_restricted else None, "credit_limit": u.credit_limit,
        "last_seen": _iso(max(filter(None, (u.last_seen_at, latest.get(u.id))), default=None)), "usage": plans.usage(u),
    } for u in found]})


def _off_limits(user) -> bool:
    """Your own account, the one in .env and, for an admin, anybody who isn't an ordinary reader."""
    return user.id == current_user.id or user.email.lower() == superuser_email() or (user.is_staff and not current_user.is_owner)


def _person(user_id):
    """The account to act on, or why not."""
    user = db.get_or_404(User, user_id)
    if _off_limits(user):
        return None, (jsonify({"error": "You can't change this account from here."}), 400)
    return user, None


# What an admin who looks after readers may do. The rest could take money, access or an account away.
READER_CARE = ("grant", "restrict", "unrestrict", "sign_out")


def _days_in(payload, most=3660) -> int:
    days = payload.get("days")
    if not isinstance(days, int) or isinstance(days, bool) or not 1 <= days <= most:
        raise ValueError(f"Days must be between 1 and {most}")
    return days


def _act(user, payload) -> dict:
    """Does one thing to one account and writes it in the diary. ValueError with a message if it can't."""
    action, reply, note = payload.get("action"), {}, ""
    most = 3660
    if not current_user.is_owner:
        if action not in READER_CARE:
            raise ValueError("Only a superuser can do this.")
        most = roles.MOST_DAYS
    if action == "grant":
        days = _days_in(payload, most)
        if not current_user.is_owner and (user.pro_until or utcnow()) + timedelta(days=days) > utcnow() + timedelta(days=most, minutes=1):
            raise ValueError(f"An admin can give Pro up to {most} days ahead.")
        user.pro_until = max(user.pro_until or utcnow(), utcnow()) + timedelta(days=days)
        note = f", {days} days"
    elif action == "revoke":
        user.pro_until = None
    elif action in ("close", "reopen"):
        user.disabled = action == "close"
    elif action == "restrict":
        if user.is_owner:
            raise ValueError("A superuser can't be restricted.")
        days = _days_in(payload, most)
        user.restricted_until = utcnow() + timedelta(days=days)
        note = f", {days} days"
    elif action == "unrestrict":
        user.restricted_until = None
    elif action == "credits":
        limit = payload.get("limit")
        if limit is not None and (not isinstance(limit, int) or isinstance(limit, bool) or not 1 <= limit <= 100_000):
            raise ValueError("Credits: a whole number from 1 to 100000, or empty for the plan's own.")
        user.credit_limit = limit
        note = f", {limit if limit else 'back to the plan'}"
    elif action == "sign_out":
        user.sign_out_everywhere()
    elif action == "reset_link":
        if user.is_owner:  # whoever holds the link becomes them
            raise ValueError("Superusers reset their password on the server, with scripts/create_superuser.py.")
        reply["link"] = accounts.make_reset_link(user)
    else:
        raise ValueError("Unknown action")
    db.session.commit()
    accounts.log(f"person_{action}", current_user.email, user.email + note)
    return reply


@admin_bp.post("/people/<int:user_id>")
@power_required("readers")
def change_person(user_id):
    """`{action, days?, limit?}`: grant (Pro for `days`), revoke, close, reopen, restrict (no questions for
    `days`), unrestrict, credits (their own `limit`, or null), sign_out or reset_link."""
    payload = body()
    user, refused = _person(user_id)
    if refused:
        return refused
    try:
        return jsonify({"ok": True, **_act(user, payload)})
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400


BULK = ("grant", "revoke", "close", "reopen", "restrict", "unrestrict", "sign_out")


@admin_bp.post("/people/bulk")
@power_required("readers")
def change_people():
    """`{ids, action, days?}` for up to 100 accounts. Your own and the .env one are passed over."""
    payload = body()
    ids = payload.get("ids")
    if not isinstance(ids, list) or not 1 <= len(ids) <= 100 or not all(type(i) is int for i in ids):
        return jsonify({"error": "Choose between 1 and 100 people."}), 400
    if payload.get("action") not in BULK:
        return jsonify({"error": "Unknown action"}), 400
    done, skipped = 0, 0
    try:
        for user in User.query.filter(User.id.in_(ids)).all():
            if _off_limits(user) or (user.is_owner and payload["action"] == "restrict"):
                skipped += 1
                continue
            _act(user, payload)
            done += 1
    except ValueError as problem:  # the same for everybody, so it stops at the first
        return jsonify({"error": str(problem)}), 400
    return jsonify({"done": done, "skipped": skipped})


def _days_of(query) -> dict:
    """Questions on each of the last 30 days, for a small chart."""
    today = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    days = {(today - timedelta(days=i)).strftime("%Y-%m-%d"): 0 for i in range(29, -1, -1)}
    for (created,) in query.filter(Message.role == "user", Message.created_at >= today - timedelta(days=29)).with_entities(Message.created_at):
        days[created.strftime("%Y-%m-%d")] += 1
    return days


def _sessions_of(query, n=8) -> list:
    rows = query.with_entities(*SESSION, func.min(Message.id), func.max(Message.created_at),
                               func.sum(case((Message.role == "user", 1), else_=0))).group_by(*SESSION).order_by(
        func.max(Message.id).desc()).limit(n).all()
    firsts = {m.id: m.content for m in Message.query.filter(Message.id.in_([r[3] for r in rows]))}
    return [{"id": first, "first_question": firsts[first][:160], "ended": ended.isoformat(), "questions": asked}
            for _, _, _, first, ended, asked in rows]


def _visit(v, rules) -> dict:
    rule = gate.covering(v.address, rules) if v.address else None
    return {"address": v.address or v.network, "whole": bool(v.address), "device": v.device, "times": v.times,
            "first_seen": v.first_seen.isoformat(), "last_seen": v.last_seen.isoformat(), "restriction": rule.id if rule else None}


@admin_bp.get("/people/<int:user_id>")
@power_required("readers")
def person(user_id):
    """One reader, closely: what they ask, how it went, and where they come from."""
    user = db.get_or_404(User, user_id)
    if user.is_owner and not current_user.is_owner:
        abort(404)
    reads = "conversations" in current_user.powers
    theirs = Message.query.filter(Message.user_id == user.id)
    guides, up, down = Counter(), 0, 0
    for m in theirs.filter(Message.role == "assistant").order_by(Message.id.desc()).limit(500):
        meta = _meta(m.meta_json)
        guides[meta.get("persona") or meta.get("agent") or ("council" if meta.get("council") else "general")] += meta.get("intent") == "ramayana"
        if m.feedback:
            up, down = up + (m.feedback.rating == "up"), down + (m.feedback.rating == "down")
    gate.forget()
    rules = Restriction.query.all()
    visits = Visit.query.filter_by(user_id=user.id).order_by(Visit.last_seen.desc()).limit(12)
    return jsonify({
        "by_day": _days_of(theirs), "guides": [{"name": k, "count": n} for k, n in guides.most_common(5) if n], "up": up, "down": down,
        "sessions": _sessions_of(theirs) if reads else [], "visits": [_visit(v, rules) for v in visits],
        "paid": sum(p.amount - p.refunded for p in Payment.query.filter_by(user_id=user.id)) / 100 if current_user.is_owner else 0,
    })


# ---------- guests: one row, until it is opened ----------

EARLIER = "earlier"  # guests from before addresses were noted, or whose address is forgotten


@admin_bp.get("/audience")
@power_required("readers")
def audience():
    """Guests, members and Pro readers side by side, by what they are today."""
    since, now = utcnow() - timedelta(days=_days()), utcnow()
    asked = db.session.query(func.count(), func.count(func.distinct(Message.user_id))).filter(Message.role == "user", Message.created_at >= since)
    pro = User.pro_until > now
    guest_asked, guests = db.session.query(func.count(), func.count(func.distinct(Message.guest_session_id))).filter(
        Message.role == "user", Message.created_at >= since, Message.guest_session_id.isnot(None)).one()

    def accounts_like(which):
        questions, readers = asked.join(User, User.id == Message.user_id).filter(which).one()
        return {"questions": questions, "readers": readers, "accounts": User.query.filter(which).count()}

    looked = db.session.query(func.count(func.distinct(Visit.address_key))).filter(Visit.user_id == 0, Visit.last_seen >= since).scalar()
    return jsonify({"tiers": [
        {"tier": "guest", "questions": guest_asked, "readers": guests, "addresses": looked},
        {"tier": "member", **accounts_like(or_(User.pro_until.is_(None), User.pro_until <= now))},
        {"tier": "pro", **accounts_like(pro)},
    ]})


@admin_bp.get("/guests")
@power_required("readers")
def guests():
    """Everybody without an account, by the address they came from. Query: `days`, `page`, `q` (part of an
    address or a device), `sort`: recent | questions."""
    gate.forget()
    since, q = utcnow() - timedelta(days=_days()), (request.args.get("q") or "").strip().lower()
    page = max(request.args.get("page", 1, type=int), 1)
    rules = Restriction.query.all()
    rows = {}
    for v in Visit.query.filter(Visit.user_id == 0, Visit.last_seen >= since).order_by(Visit.last_seen.desc()):
        row = rows.setdefault(v.address_key, {"key": v.address_key, **_visit(v, rules), "devices": [], "times": 0, "questions": 0, "sessions": 0, "joined": 0})
        row["devices"] = sorted({*row["devices"], v.device})
        row["times"] += v.times
        row["first_seen"] = min(row["first_seen"], v.first_seen.isoformat())
    asked = db.session.query(
        GuestSession.address_key, func.count(func.distinct(GuestSession.id)), func.count(Message.id), func.max(Message.created_at),
    ).join(Message, Message.guest_session_id == GuestSession.id).filter(
        Message.role == "user", Message.created_at >= since).group_by(GuestSession.address_key)
    for key, sessions_, questions, latest in asked:
        row = rows.setdefault(key or EARLIER, {
            "key": key or EARLIER, "address": None, "whole": False, "devices": [], "times": 0, "first_seen": None,
            "last_seen": latest.isoformat(), "restriction": None, "joined": 0, "sessions": 0, "questions": 0})
        row["sessions"], row["questions"] = row["sessions"] + sessions_, row["questions"] + questions
    joined = db.session.query(GuestSession.address_key, func.count()).filter(
        GuestSession.claimed_at >= since).group_by(GuestSession.address_key)
    for key, n in joined:
        if (key or EARLIER) in rows:
            rows[key or EARLIER]["joined"] = n
    found = [r for r in rows.values() if not q or q in (r["address"] or "").lower() or any(q in d.lower() for d in r["devices"])]
    found.sort(key=lambda r: (r["questions"], r["last_seen"]) if request.args.get("sort") == "questions" else r["last_seen"], reverse=True)
    for r in found:
        r.pop("device", None)
    return jsonify({"total": len(found), "page": page, "pages": max(1, -(-len(found) // PAGE_SIZE)),
                    "guests": found[(page - 1) * PAGE_SIZE:page * PAGE_SIZE], "keep_days": site_settings.get("address_days")})


def _guest_ids(key):
    """The guest sessions behind one row of the list."""
    return GuestSession.query.filter(GuestSession.address_key == (None if key == EARLIER else key)).with_entities(GuestSession.id)


@admin_bp.get("/guests/<key>")
@power_required("readers")
def guest(key):
    theirs = Message.query.filter(Message.guest_session_id.in_(_guest_ids(key).scalar_subquery()))
    rules = Restriction.query.all()
    visits = Visit.query.filter_by(user_id=0, address_key=key).order_by(Visit.last_seen.desc()).limit(12)
    return jsonify({"by_day": _days_of(theirs), "sessions": _sessions_of(theirs, 12) if "conversations" in current_user.powers else [], "visits": [_visit(v, rules) for v in visits]})


@admin_bp.delete("/guests/<key>")
@superuser_required
def delete_guest(key):
    """Everything written from one address without an account. `{confirm: true}`."""
    if body().get("confirm") is not True:
        return jsonify({"error": "Confirm that you want to delete these."}), 400
    ids = _guest_ids(key).scalar_subquery()
    messages = Message.query.filter(Message.guest_session_id.in_(ids))
    # SQLite hands a deleted message's id to a new one, so its feedback has to go first.
    Feedback.query.filter(Feedback.message_id.in_(messages.with_entities(Message.id).scalar_subquery())).delete(synchronize_session=False)
    count = messages.delete(synchronize_session=False)
    # The sessions stay, empty, so that deleting doesn't hand out fresh free questions.
    Visit.query.filter_by(user_id=0, address_key=key).delete(synchronize_session=False)
    db.session.commit()
    accounts.log("guest_delete", current_user.email, f"{count} messages")
    return jsonify({"deleted": count})


@admin_bp.get("/restrictions")
@power_required("readers")
def restrictions():
    now = utcnow()
    return jsonify({"restrictions": [{
        "id": r.id, "network": r.cidr, "covers": r.covers, "reason": r.reason, "until": _iso(r.until), "since": r.created_at.isoformat(),
        "over": bool(r.until and r.until <= now), "yours": current_user.is_owner or r.set_by == current_user.id,
    } for r in Restriction.query.order_by(Restriction.id.desc())]})


@admin_bp.post("/restrictions")
@power_required("readers")
def add_restriction():
    """`{address, covers: guests | everyone, days?, reason?}`"""
    payload = body()
    try:
        row = gate.restrict(text(payload, "address"), payload.get("covers"), payload.get("days"), text(payload, "reason"), current_user)
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400
    accounts.log("restrict", current_user.email, f"{row.cidr}, {row.covers}, {f'until {row.until:%Y-%m-%d}' if row.until else 'until lifted'}")
    return jsonify({"id": row.id})


@admin_bp.delete("/restrictions/<int:rule_id>")
@power_required("readers")
def lift_restriction(rule_id):
    row = db.get_or_404(Restriction, rule_id)
    if not current_user.is_owner and row.set_by != current_user.id:
        return jsonify({"error": "Somebody else set this one, so it is theirs to lift."}), 403
    cidr = row.cidr
    db.session.delete(row)
    db.session.commit()
    accounts.log("lift", current_user.email, cidr)
    return jsonify({"ok": True})


# ---------- discounts ----------


def _discounts():
    return jsonify({"discounts": [{**d, "yours": current_user.is_owner or d.pop("set_by") == current_user.id} for d in discounts.listing()], "price": site_settings.get("pro_price_inr"), "can_buy": billing.ready()})


@admin_bp.get("/discounts")
@power_required("offers")
def get_discounts():
    return _discounts()


@admin_bp.get("/discounts/outlook")
@power_required("offers")
def discount_outlook():
    """What `?percent=` off would leave, before anything is saved."""
    return jsonify(discounts.outlook(min(max(request.args.get("percent", 0, type=int), 0), 90)))


@admin_bp.post("/discounts")
@power_required("offers")
def add_discount():
    try:
        row = discounts.create(body(), current_user)
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400
    what = f"{row.percent}% off" if row.percent else f"{row.gift_days} days of Pro"
    accounts.log("discount", current_user.email, f"{row.code or 'for everybody'}, {what}")
    return _discounts()


@admin_bp.post("/discounts/<int:discount_id>")
@power_required("offers")
def change_discount(discount_id):
    """`{off: bool}`. One in use can't be deleted: subscribers and accounts still point to it."""
    row = db.get_or_404(Discount, discount_id)
    if not current_user.is_owner and row.set_by != current_user.id:
        return jsonify({"error": "Somebody else made this one, so it is theirs to change."}), 403
    row.off = body().get("off") is True
    db.session.commit()
    accounts.log("discount_off" if row.off else "discount_on", current_user.email, row.code or f"for everybody, {row.percent}% off")
    return _discounts()


@admin_bp.delete("/people/<int:user_id>")
@superuser_required
def delete_person(user_id):
    user, refused = _person(user_id)
    if refused:
        return refused
    if body().get("email") != user.email:
        return jsonify({"error": "Type their email address to confirm."}), 400
    try:
        billing.stop_now(user)
    except billing.Unavailable:
        return jsonify({"error": "Razorpay didn't answer, so their subscription still runs and nothing was deleted."}), 502
    accounts.delete(user)
    accounts.log("person_delete", current_user.email, f"account {user_id}")
    return jsonify({"ok": True})


# ---------- admins: made, changed and unmade by a superuser ----------


@admin_bp.get("/admins")
@superuser_required
def admins():
    """Everybody with powers, what the powers are, and what each admin has done with them lately."""
    named = current_app.config.get("ADMIN_EMAILS", [])
    staff = User.query.filter(or_(User.powers_json.isnot(None), User.is_superuser.is_(True), func.lower(User.email).in_([*named, superuser_email()]))).order_by(User.id)
    since = utcnow() - timedelta(days=30)
    done = dict(db.session.query(Event.actor, func.count()).filter(Event.created_at >= since, Event.kind != "answer_failed").group_by(Event.actor))
    return jsonify({
        "powers": roles.describe(), "suspended": site_settings.get("admins_suspended"),
        "limits": {"days": roles.MOST_DAYS, "percent": roles.MOST_PERCENT, "uses": roles.MOST_USES},
        "admins": [{
            "id": u.id, "name": u.name, "email": u.email, "role": "superuser" if u.is_owner else "admin", "powers": list(u.given_powers),
            "fixed": u.is_owner or u.email.lower() in named, "you": u.id == current_user.id, "closed": bool(u.disabled),
            "last_seen": _iso(u.last_seen_at), "actions": done.get(u.email, 0),
        } for u in staff if u.is_staff],
    })


@admin_bp.post("/admins")
@superuser_required
def set_admin():
    """`{email, powers: [...]}`. An empty list makes them an ordinary reader again."""
    payload = body()
    email = text(payload, "email").strip().lower()
    try:
        powers = roles.tidy(payload.get("powers"))
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400
    user = User.query.filter(func.lower(User.email) == email).first()
    if user is None:
        return jsonify({"error": "Nobody has an account with that address. Ask them to sign up first."}), 404
    if user.is_owner or email in current_app.config.get("ADMIN_EMAILS", []):
        return jsonify({"error": "This account's powers come from the server's settings, so they are changed there."}), 400
    user.powers_json = json.dumps(powers) if powers else None
    db.session.commit()
    accounts.log("admin_set" if powers else "admin_end", current_user.email, f"{user.email}: {', '.join(powers)}" if powers else user.email)
    return admins()


# ---------- workflow ----------

STAGES = ("listen", "read", "write", "first_word")


@admin_bp.get("/workflow")
@power_required("insights")
def workflow():
    """How answers are being made: time at each step, what was reused, and what went wrong."""
    since = datetime.utcnow() - timedelta(days=_days())
    times = {stage: [] for stage in STAGES}
    cached = answered = 0
    latest = []
    for m in Message.query.filter(Message.role == "assistant", Message.created_at >= since).order_by(Message.id.desc()).yield_per(500):
        meta = _meta(m.meta_json)
        if meta.get("intent") != "ramayana":
            continue
        answered += 1
        cached += bool(meta.get("cached"))
        for stage, seconds in (meta.get("timings") or {}).items():
            if stage in times:
                times[stage].append(seconds)
        if len(latest) < 12:
            council = meta.get("council")
            latest.append({
                "time": m.created_at.isoformat(), "seconds": meta.get("seconds"), "timings": meta.get("timings"), "cached": bool(meta.get("cached")),
                "by": meta.get("persona") or meta.get("agent") or (f"{len(council)} guides" if council else "general"),
                "model": meta.get("model"), "passages": meta.get("chunk_count"), "relevance": meta.get("top_relevance"),
                "misquotes": len((meta.get("quotes") or {}).get("missing", [])),
            })
    failures = Event.query.filter(Event.kind == "answer_failed", Event.created_at >= since)
    return jsonify({
        "stages": [{"stage": s, "median": _percentile(v, 0.5), "p95": _percentile(v, 0.95), "count": len(v)} for s, v in times.items()],
        "answers": answered, "cached": cached, "failed": failures.count(), "latest": latest,
        "failures": [{"time": e.created_at.isoformat(), "detail": e.detail} for e in failures.order_by(Event.id.desc()).limit(8)],
        "live": _live(),
    })


def _live() -> dict:
    slots, limit = current_app.extensions["chat_slots"], current_app.config["CHAT_MAX_CONCURRENT"]
    recent = db.session.query(Message.user_id, Message.guest_session_id).filter(
        Message.role == "user", Message.created_at >= datetime.utcnow() - timedelta(minutes=15)).distinct().count()
    hour = Message.query.filter(Message.role == "user", Message.created_at >= datetime.utcnow() - timedelta(hours=1)).count()
    index = current_app.extensions.get("hybrid_index")
    return {
        "writing": limit - slots._value, "slots": limit,  # a semaphore has no public way to read its count
        "readers": recent, "hour": hour, "passages": getattr(index, "size", None), "ready": index is not None,
        "model": llm_settings().model, "provider": llm_settings().provider,
    }


@admin_bp.get("/live")
@admin_required
def live():
    return jsonify(_live())


# ---------- money, database, connections and the diary ----------


@admin_bp.get("/finance")
@superuser_required
def finance_report():
    return jsonify(finance.report(_days()))


@admin_bp.get("/database")
@superuser_required
def database():
    return jsonify(upkeep.overview())


@admin_bp.get("/database/<table>")
@superuser_required
def database_table(table):
    found = upkeep.rows(table, max(request.args.get("page", 1, type=int), 1))
    return jsonify(found) if found else (jsonify({"error": "No such table"}), 404)


@admin_bp.post("/database")
@superuser_required
def database_task():
    """`{task}`: backup, check, optimise or forget_answers."""
    task = body().get("task")
    try:
        if task == "backup":
            result = upkeep.back_up()
        elif task == "check":
            result = upkeep.check()
        elif task == "optimise":
            upkeep.optimise()
            plans.tidy()
            gate.forget()
            result = "ok"
        elif task == "forget_answers":  # ready answers to our own suggested questions; they are written again when asked
            result = str(CachedAnswer.query.delete())
            db.session.commit()
        else:
            return jsonify({"error": "Unknown task"}), 400
    except upkeep.NotSqlite:
        return jsonify({"error": "This works for a SQLite file only. Use your database's own tools."}), 400
    accounts.log(f"database_{task}", current_user.email, result)
    return jsonify({"result": result, **upkeep.overview()})


@admin_bp.get("/backups/<name>")
@superuser_required
def download_backup(name):
    path = upkeep.backup_path(name)
    if not path:
        return jsonify({"error": "No such backup"}), 404
    accounts.log("backup_download", current_user.email, name)
    return send_file(path, as_attachment=True, download_name=name)


@admin_bp.get("/connections")
@superuser_required
def connections():
    """Which outside services are set up, and the addresses to paste into their consoles. Says whether
    a key is there, never what it is."""
    config = current_app.config

    def missing(*keys):
        return [k for k in keys if not config.get(k)]

    def address(endpoint):
        return url_for(endpoint, _external=True)

    google, facebook = missing("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"), missing("FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET")
    return jsonify({"connections": [
        {"id": "model", "name": "Language model", "on": llm_settings().is_local or bool(config["OPENAI_API_KEY"]),
         "missing": [] if llm_settings().is_local else missing("OPENAI_API_KEY"), "note": f"{llm_settings().provider}, {llm_settings().model}", "addresses": []},
        {"id": "google", "name": "Sign in with Google", "on": "google" in oauth._registry, "missing": google,
         "console": "https://console.cloud.google.com/apis/credentials",
         "addresses": [["Authorized redirect URI", address("auth.google_callback")]]},
        {"id": "facebook", "name": "Sign in with Facebook", "on": "facebook" in oauth._registry, "missing": facebook,
         "console": "https://developers.facebook.com/apps",
         "addresses": [["Valid OAuth redirect URI", address("auth.facebook_callback")], ["Data deletion request URL", address("auth.facebook_deletion")]]},
        {"id": "razorpay", "name": "Payments with Razorpay", "on": billing.ready(), "missing": missing(*billing.KEYS),
         "console": "https://dashboard.razorpay.com", "addresses": [["Webhook URL", address("billing.webhook")]],
         "note": "Webhook events: subscription.* and refund.processed"},
        {"id": "cookies", "name": "Secure cookies", "on": config["SESSION_COOKIE_SECURE"], "addresses": [],
         "missing": [] if config["SESSION_COOKIE_SECURE"] else ["SESSION_COOKIE_SECURE=true"], "note": "Needed as soon as the site is on https."},
    ]})


@admin_bp.get("/events")
@superuser_required
def events():
    page = max(request.args.get("page", 1, type=int), 1)
    found = Event.query.order_by(Event.id.desc()).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)
    return jsonify({"pages": max(1, -(-Event.query.count() // PAGE_SIZE)), "events": [
        {"time": e.created_at.isoformat(), "kind": e.kind, "actor": e.actor, "detail": e.detail} for e in found]})
