import csv
import io
import json
import re
from collections import Counter
from datetime import datetime, timedelta

from flask import Blueprint, Response, jsonify, request
from sqlalchemy import case, func

from src.extensions import db
from src.models import GUEST_MESSAGE_LIMIT, AppSetting, Feedback, GuestSession, Message, User
from src.permissions import admin_required

admin_bp = Blueprint("admin", __name__)

AD_LEVEL_KEY = "ad_level"
MIN_AD_LEVEL = 0
MAX_AD_LEVEL = 2
MAX_DAYS = 365
PAGE_SIZE = 25

# One sitting of one reader. Messages from before conversations existed form one session per reader.
SESSION = (Message.user_id, Message.guest_session_id, Message.conversation_id)


def _days() -> int:
    return min(max(request.args.get("days", 30, type=int), 1), MAX_DAYS)


def _meta(raw) -> dict:
    return json.loads(raw) if raw else {}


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
            "reached_limit": guests.filter(GuestSession.message_count >= GUEST_MESSAGE_LIMIT).count(),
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
    return Response("\ufeff" + out.getvalue(), mimetype="text/csv", headers={
        "Content-Disposition": f"attachment; filename=grantha-questions-{datetime.utcnow():%Y-%m-%d}.csv",
        "Cache-Control": "no-store",
    })


@admin_bp.get("/ad-level")
def get_ad_level():
    # Deliberately unauthenticated — every visitor's UI needs this to decide
    # what (if anything) to render, not just admins.
    row = db.session.get(AppSetting, AD_LEVEL_KEY)
    return jsonify({"level": int(row.value) if row else 0})


@admin_bp.post("/ad-level")
@admin_required
def set_ad_level():
    payload = request.get_json(force=True) or {}
    level = payload.get("level")
    if not isinstance(level, int) or isinstance(level, bool) or not (MIN_AD_LEVEL <= level <= MAX_AD_LEVEL):
        return jsonify({"error": f"'level' must be an integer between {MIN_AD_LEVEL} and {MAX_AD_LEVEL}"}), 400

    row = db.session.get(AppSetting, AD_LEVEL_KEY)
    if row is None:
        db.session.add(AppSetting(key=AD_LEVEL_KEY, value=str(level)))
    else:
        row.value = str(level)
    db.session.commit()
    return jsonify({"level": level})
