import csv
import io
import json
import re
from collections import Counter
from datetime import datetime, timedelta

from flask import Blueprint, Response, current_app, jsonify, request, send_file, url_for
from flask_login import current_user
from sqlalchemy import case, func, or_

from src import accounts, billing, finance, plans, site_settings, upkeep
from src.extensions import db, oauth
from src.llm import settings as llm_settings
from src.models import Event, Feedback, GuestSession, Message, User, utcnow
from src.permissions import admin_required
from src.security import body
from src.superuser import superuser_email

admin_bp = Blueprint("admin", __name__)

MAX_DAYS = 365
PAGE_SIZE = 25

# One sitting of one reader. Messages from before conversations existed form one session per reader.
SESSION = (Message.user_id, Message.guest_session_id, Message.conversation_id)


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
@admin_required
def stats():
    """Everything on the dashboard's overview, for the last `days` days (default 30)."""
    # Naive UTC throughout: created_at comes from SQLite's CURRENT_TIMESTAMP, which is naive.
    days = _days()
    now = datetime.utcnow()
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start = midnight - timedelta(days=days - 1)
    end = now + timedelta(days=1)

    by_day = {(start + timedelta(days=i)).strftime("%Y-%m-%d"): 0 for i in range(days)}
    signups_by_day = dict(by_day)
    by_hour = [0] * 24  # UTC; the browser shifts it to the viewer's clock
    asked = Counter()
    wording = {}
    for content, created in db.session.query(Message.content, Message.created_at).filter(
        Message.role == "user", Message.created_at >= start
    ):
        by_day[created.strftime("%Y-%m-%d")] += 1
        by_hour[created.hour] += 1
        key = re.sub(r"\W+", " ", content.lower()).strip()
        asked[key] += 1
        wording.setdefault(key, content.strip()[:200])
    for (created,) in db.session.query(User.created_at).filter(User.created_at >= start):
        signups_by_day[created.strftime("%Y-%m-%d")] += 1

    # What the pipeline recorded about each answer (Message.meta_json) can't be queried in SQL.
    intents, guides, voices, modes, books, models = (Counter() for _ in range(6))
    seconds, tokens, answers, quotes, misquotes = [], 0, 0, 0, 0
    for raw_meta, raw_sources in db.session.query(Message.meta_json, Message.sources_json).filter(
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
        books.update({s.get("source_file") for s in json.loads(raw_sources or "[]")})

    def ranked(counter, n=12):
        return [{"name": name, "count": count} for name, count in counter.most_common(n) if name]

    current = _period(start, end)
    guests = GuestSession.query.filter(GuestSession.created_at >= start)
    guest_total = guests.count()
    claimed = guests.filter(GuestSession.claimed_by_user_id.isnot(None)).count()

    return jsonify({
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
        "questions_by_hour": by_hour,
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
        "top_questions": [{"question": wording[key], "count": n} for key, n in asked.most_common(12)],
    })


def _reader(user_id, guest_id, users) -> dict:
    user = users.get(user_id)
    if user:
        return {"name": user.name, "email": user.email, "guest": False}
    return {"name": f"Guest {(guest_id or '?')[:6]}", "email": None, "guest": True}


@admin_bp.get("/sessions")
@admin_required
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
@admin_required
def session_transcript(first_message_id):
    """One session from its first question to its last, with the reader's feedback on each answer."""
    first = db.get_or_404(Message, first_message_id)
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
@admin_required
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


def _change(changes: dict) -> dict:
    changed = site_settings.put(changes)
    for key, (old, new) in changed.items():
        accounts.log("setting", current_user.email, f"{site_settings.SETTINGS[key].label}: {old!r} to {new!r}")
    return changed


@admin_bp.get("/settings")
@admin_required
def get_settings():
    return jsonify({"settings": site_settings.describe()})


@admin_bp.post("/settings")
@admin_required
def change_settings():
    """`{key: value, ...}`. All of them are saved, or none."""
    try:
        _change(body())
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400
    return jsonify({"settings": site_settings.describe()})


@admin_bp.get("/ad-level")
def get_ad_level():
    # Deliberately open: every visitor's page needs this to decide what to render.
    return jsonify({"level": site_settings.get("ad_level")})


@admin_bp.post("/ad-level")
@admin_required
def set_ad_level():
    level = body().get("level")
    try:
        _change({"ad_level": level})
    except ValueError as problem:
        return jsonify({"error": str(problem)}), 400
    return jsonify({"level": level})


# ---------- people ----------


@admin_bp.get("/people")
@admin_required
def people():
    """Accounts, newest first. Query: `q` (name or email), `show`: all | pro | active | closed, `page`."""
    page, q, show = max(request.args.get("page", 1, type=int), 1), (request.args.get("q") or "").strip(), request.args.get("show")
    query = User.query
    if q:
        query = query.filter(or_(User.name.icontains(q, autoescape=True), User.email.icontains(q, autoescape=True)))
    now = utcnow()
    wanted = {"pro": User.pro_until > now, "active": User.last_seen_at > now - timedelta(days=7), "closed": User.disabled.is_(True)}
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
        "last_seen": _iso(max(filter(None, (u.last_seen_at, latest.get(u.id))), default=None)), "usage": plans.usage(u),
    } for u in found]})


def _person(user_id):
    """The account to act on. The .env superuser and your own account are off limits here."""
    user = db.get_or_404(User, user_id)
    if user.id == current_user.id or user.email.lower() == superuser_email():
        return None, (jsonify({"error": "You can't change this account from here."}), 400)
    return user, None


@admin_bp.post("/people/<int:user_id>")
@admin_required
def change_person(user_id):
    """`{action, days?}`: grant (Pro for `days`), revoke, close, reopen, sign_out or reset_link."""
    payload = body()
    action = payload.get("action")
    user, refusal = _person(user_id)
    if refusal:
        return refusal
    reply = {}
    if action == "grant":
        days = payload.get("days")
        if not isinstance(days, int) or isinstance(days, bool) or not 1 <= days <= 3660:
            return jsonify({"error": "Days must be between 1 and 3660"}), 400
        user.pro_until = max(user.pro_until or utcnow(), utcnow()) + timedelta(days=days)
    elif action == "revoke":
        user.pro_until = None
    elif action in ("close", "reopen"):
        user.disabled = action == "close"
    elif action == "sign_out":
        user.sign_out_everywhere()
    elif action == "reset_link":
        if user.is_admin:  # whoever holds the link becomes them
            return jsonify({"error": "Admins reset their password on the server, with scripts/create_superuser.py."}), 400
        reply["link"] = accounts.make_reset_link(user)
    else:
        return jsonify({"error": "Unknown action"}), 400
    db.session.commit()
    accounts.log(f"person_{action}", current_user.email, user.email + (f", {payload['days']} days" if action == "grant" else ""))
    return jsonify({"ok": True, **reply})


@admin_bp.delete("/people/<int:user_id>")
@admin_required
def delete_person(user_id):
    user, refusal = _person(user_id)
    if refusal:
        return refusal
    if body().get("email") != user.email:
        return jsonify({"error": "Type their email address to confirm."}), 400
    try:
        billing.stop_now(user)
    except billing.Unavailable:
        return jsonify({"error": "Razorpay didn't answer, so their subscription still runs and nothing was deleted."}), 502
    accounts.delete(user)
    accounts.log("person_delete", current_user.email, f"account {user_id}")
    return jsonify({"ok": True})


# ---------- workflow ----------

STAGES = ("listen", "read", "write", "first_word")


@admin_bp.get("/workflow")
@admin_required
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
@admin_required
def finance_report():
    return jsonify(finance.report(_days()))


@admin_bp.get("/database")
@admin_required
def database():
    return jsonify(upkeep.overview())


@admin_bp.get("/database/<table>")
@admin_required
def database_table(table):
    found = upkeep.rows(table, max(request.args.get("page", 1, type=int), 1))
    return jsonify(found) if found else (jsonify({"error": "No such table"}), 404)


@admin_bp.post("/database")
@admin_required
def database_task():
    """`{task}`: backup, check or optimise."""
    task = body().get("task")
    try:
        if task == "backup":
            result = upkeep.back_up()
        elif task == "check":
            result = upkeep.check()
        elif task == "optimise":
            upkeep.optimise()
            plans.tidy()
            result = "ok"
        else:
            return jsonify({"error": "Unknown task"}), 400
    except upkeep.NotSqlite:
        return jsonify({"error": "This works for a SQLite file only. Use your database's own tools."}), 400
    accounts.log(f"database_{task}", current_user.email, result)
    return jsonify({"result": result, **upkeep.overview()})


@admin_bp.get("/backups/<name>")
@admin_required
def download_backup(name):
    path = upkeep.backup_path(name)
    if not path:
        return jsonify({"error": "No such backup"}), 404
    accounts.log("backup_download", current_user.email, name)
    return send_file(path, as_attachment=True, download_name=name)


@admin_bp.get("/connections")
@admin_required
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
@admin_required
def events():
    page = max(request.args.get("page", 1, type=int), 1)
    found = Event.query.order_by(Event.id.desc()).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)
    return jsonify({"pages": max(1, -(-Event.query.count() // PAGE_SIZE)), "events": [
        {"time": e.created_at.isoformat(), "kind": e.kind, "actor": e.actor, "detail": e.detail} for e in found]})
