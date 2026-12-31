import json
import os
import queue
import re
import tempfile
import threading
import time
import uuid

from flask import Blueprint, Response, current_app, jsonify, request
from flask_login import current_user
from sqlalchemy import func
from werkzeug.utils import secure_filename

from src import accounts, billing, cache, discounts, gate, ledger, plans, site_settings
from src.extensions import db, oauth
from src.llm import explain_failure
from src.models import GUEST_COOKIE_NAME, Feedback, GuestSession, Message, User, utcnow
from src.permissions import power_required
from src.rag import answer_question
from src.security import address_key, body, limited, text

chat_bp = Blueprint("chat", __name__)

EARLIER = "earlier"  # stands for messages saved before conversations had ids
RECENT_LIMIT = 30
MAX_QUESTION_LENGTH = 4000
MAX_COMMENT_LENGTH = 2000
PUBLIC_META = ("agent", "persona", "council", "quotes", "science")

GUEST_COOKIE_MAX_AGE = 7 * 24 * 3600  # 7 days — long enough to survive a closed tab, short enough to not linger


def _set_guest_cookie(response, guest_session_id: str):
    response.set_cookie(
        GUEST_COOKIE_NAME,
        guest_session_id,
        max_age=GUEST_COOKIE_MAX_AGE,
        httponly=True,
        samesite="Lax",
        secure=current_app.config.get("SESSION_COOKIE_SECURE", False),
    )


def load_guest_session():
    """Returns the caller's unclaimed GuestSession, or None if their cookie
    is missing/unknown/already claimed (e.g. after they logged in elsewhere).
    Does NOT create one — callers that need a guaranteed session use
    _get_or_create_guest_session instead.
    """
    guest_id = request.cookies.get(GUEST_COOKIE_NAME)
    if not guest_id:
        return None
    gs = db.session.get(GuestSession, guest_id)
    if gs is None or gs.claimed_by_user_id is not None:
        return None
    return gs


def _get_or_create_guest_session():
    gs = load_guest_session()
    if gs is not None:
        return gs, False
    gs = GuestSession(id=uuid.uuid4().hex, address_key=address_key())
    db.session.add(gs)
    db.session.commit()
    return gs, True


@chat_bp.get("/site")
def site():
    """What every page needs to know before anything else."""
    reader = current_user if current_user.is_authenticated else None
    gate.note_visit(reader.id if reader else 0)
    tier = site_settings.tier_of(reader)
    sale = discounts.sale() if billing.ready() else None
    return jsonify({
        "ad_level": site_settings.get(f"ads_{tier}"),
        "sponsor": {"text": site_settings.get("sponsor_text"), "link": site_settings.get("sponsor_link")},
        "councils": site_settings.get(f"council_{tier}"),
        "sale": {"percent": sale.percent, "until": sale.until.isoformat() if sale.until else None} if sale else None,
        "announcement": site_settings.get("announcement"),
        "featured": [i for i in site_settings.get("featured").split(",") if i],
        "paused": site_settings.get("maintenance"),
        "signups_open": site_settings.get("signups_open"),
        "guest_limit": site_settings.get("guest_limit"),
        "member_daily": site_settings.get("member_daily"),
        "choices": [{"id": c.id, "name": c.name, "credits": c.credits} for c in plans.CHOICES.values()],
        "providers": {name: name in oauth._registry for name in ("google", "facebook")},
    })


@chat_bp.get("/health")
def health():
    return jsonify({
        "ok": True,
        "vector_db": "chroma",
        "collection": os.getenv("CHROMA_COLLECTION", "ramayana_kb"),
        "authenticated": current_user.is_authenticated,
    })


def _current_owner():
    """The filter that selects this caller's messages, and their GuestSession if they are a guest.
    (None, None) for a visitor who hasn't asked anything yet."""
    if current_user.is_authenticated:
        return {"user_id": current_user.id}, None
    gs = load_guest_session()
    return ({"guest_session_id": gs.id}, gs) if gs else (None, None)


def _guest_dict(gs):
    if current_user.is_authenticated:
        return None
    limit = site_settings.get("guest_limit")
    return gs.to_public_dict() if gs else {"remaining": limit, "limit": limit}


def _usage():
    return plans.usage(current_user) if current_user.is_authenticated else None


def _conversation_id(raw):
    """A browser-minted id, or None. It only ever narrows the caller's own messages, so knowing
    someone else's id gives access to nothing."""
    return raw if isinstance(raw, str) and re.fullmatch(r"[A-Za-z0-9-]{8,36}", raw) else None


def _in_conversation(query, conversation):
    if conversation == EARLIER:
        return query.filter(Message.conversation_id.is_(None))
    return query.filter_by(conversation_id=conversation)


@chat_bp.get("/chat/history")
def chat_history():
    """One conversation (`?conversation=<id>`), or everything the caller has ever asked."""
    owner, gs = _current_owner()
    messages = []
    if owner:
        query = Message.query.filter_by(**owner)
        if request.args.get("conversation"):
            query = _in_conversation(query, request.args["conversation"])
        messages = query.order_by(Message.created_at.asc(), Message.id.asc()).all()
    return jsonify({"messages": [m.to_public_dict() for m in messages], "guest": _guest_dict(gs)})


@chat_bp.get("/chat/conversations")
def conversations():
    """The caller's recent conversations, newest first, titled by their opening question."""
    owner, gs = _current_owner()
    items = []
    if owner:
        groups = (
            db.session.query(Message.conversation_id, func.min(Message.id), func.max(Message.id))
            .filter_by(role="user", **owner)
            .group_by(Message.conversation_id)
            .order_by(func.max(Message.id).desc())
            .limit(RECENT_LIMIT)
            .all()
        )
        firsts = {m.id: m for m in Message.query.filter(Message.id.in_([first for _, first, _ in groups]))}
        items = [
            {
                "id": conversation or EARLIER,
                "title": firsts[first].content[:90] if conversation else "Earlier questions",
                "ts": firsts[first].created_at.isoformat() if firsts[first].created_at else None,
            }
            for conversation, first, _ in groups
        ]
    return jsonify({"conversations": items, "guest": _guest_dict(gs), "usage": _usage()})


@chat_bp.get("/chat/search")
@limited(60, 60)
def search():
    """The caller's own messages that hold these words, newest first."""
    owner, _ = _current_owner()
    q = (request.args.get("q") or "").strip()[:200]
    found = Message.query.filter_by(**owner).filter(Message.content.icontains(q, autoescape=True)).order_by(
        Message.id.desc()).limit(12).all() if owner and len(q) > 1 else []

    def around(content):
        at = max(0, content.lower().find(q.lower()) - 40)
        return ("…" if at else "") + content[at:at + 140]

    return jsonify({"found": [{
        "conversation": m.conversation_id or EARLIER, "role": m.role, "text": around(m.content), "ts": m.created_at.isoformat(),
    } for m in found]})


@chat_bp.get("/chat/saved")
def saved():
    """Answers the caller chose to keep, newest first."""
    owner, _ = _current_owner()
    rows = Message.query.filter_by(saved=True, **owner).order_by(Message.id.desc()).limit(200).all() if owner else []
    return jsonify({"saved": [{**m.to_public_dict(), "conversation": m.conversation_id or EARLIER} for m in rows]})


@chat_bp.post("/chat/save")
def save_answer():
    """`{message_id, saved}` on one of the caller's own answers."""
    payload = body()
    owner, _ = _current_owner()
    message = _own_answer(payload.get("message_id"), owner)
    if not message:
        return jsonify({"error": "No such answer"}), 404
    message.saved = payload.get("saved") is True
    db.session.commit()
    return jsonify({"saved": message.saved})


def _own_answer(message_id, owner):
    if not owner or not isinstance(message_id, int):
        return None
    return Message.query.filter_by(id=message_id, role="assistant", **owner).first()


def _take_guest_question(gs) -> bool:
    """Spends one free question. A single conditional UPDATE, so ten tabs asking in the same instant
    can't all read "one left"."""
    taken = GuestSession.query.filter(
        GuestSession.id == gs.id, GuestSession.message_count < site_settings.get("guest_limit")
    ).update({GuestSession.message_count: GuestSession.message_count + 1}, synchronize_session=False)
    db.session.commit()
    return bool(taken)


def _return_guest_question(guest_id):
    GuestSession.query.filter_by(id=guest_id).update(
        {GuestSession.message_count: GuestSession.message_count - 1}, synchronize_session=False
    )
    db.session.commit()


def _answer_and_save(job, emit=None):
    """Answers one question and stores the reply. Returns (body, status).

    May run on a worker thread, and finishes even if the reader has closed the page: the answer
    they paid a question for will be waiting under "Recent".
    """
    app = current_app._get_current_object()
    started = time.monotonic()
    first_word = None

    def note(event):
        nonlocal first_word
        if event["type"] == "token" and first_word is None:
            first_word = round(time.monotonic() - started, 2)
        emit(event)

    try:
        # An opening question may already have been answered, word for word, for someone else.
        key = None if job["history"] else cache.key_for(job["question"], job["options"])
        ready = key and cache.get(key)
        answer, sources, meta = ready or answer_question(
            job["question"],
            app.extensions["hybrid_index"],
            k=app.config["RETRIEVAL_K"],
            fetch_k=app.config["RETRIEVAL_FETCH_K"],
            score_threshold=app.config["RETRIEVAL_SCORE_THRESHOLD"],
            history=job["history"],
            **job["options"],
            **({"emit": note} if emit else {}),
        )
        if key and job["suggested"] and not ready:
            cache.put(key, answer, sources, meta)
    except Exception as error:
        # The user's question is already saved regardless of outcome. A provider hiccup
        # shouldn't surface as a raw 500/stack trace, or cost a guest a free question.
        app.logger.exception("answer_question failed for question: %r", job["question"])
        db.session.rollback()
        if job["guest_id"]:
            _return_guest_question(job["guest_id"])
        if job["receipt"]:
            plans.give_back(job["receipt"])
        accounts.log("answer_failed", detail=f"{type(error).__name__}: {explain_failure(error)}")
        return {"error": explain_failure(error)}, 502
    finally:
        ledger.flush()

    if meta.get("cached") and job["receipt"]:
        plans.give_back(job["receipt"])  # it cost us nothing, so it costs them nothing
    meta = {**meta, "seconds": round(time.monotonic() - started, 1)}
    if first_word is not None and "timings" in meta:
        meta["timings"]["first_word"] = first_word
    owner = job["owner"]
    if job["guest_id"]:
        # They may have signed in while this was being written, which moved the conversation to their account.
        gs = db.session.get(GuestSession, job["guest_id"], populate_existing=True)
        if gs.claimed_by_user_id:
            owner = {"user_id": gs.claimed_by_user_id}
    reply = Message(
        role="assistant", content=answer, sources_json=json.dumps(sources), meta_json=json.dumps(meta),
        conversation_id=job["conversation"], **owner,
    )
    db.session.add(reply)
    db.session.commit()

    guest = db.session.get(GuestSession, job["guest_id"]).to_public_dict() if job["guest_id"] else None
    # Only the parts of meta the UI renders; the rest stays in the stored message.
    public_meta = {key: meta[key] for key in PUBLIC_META if key in meta}
    user = db.session.get(User, owner["user_id"]) if owner.get("user_id") else None
    return {"message_id": reply.id, "answer": answer, "sources": sources, "meta": public_meta, "guest": guest,
            "usage": plans.usage(user) if user else None}, 200


def _stream(job, release):
    """Newline-delimited JSON: progress events while the sub-agents work, then `done` or `error`."""
    app = current_app._get_current_object()
    events = queue.SimpleQueue()

    def work():
        with app.app_context():
            try:
                reply, status = _answer_and_save(job, emit=events.put)
                events.put({"type": "done", **reply} if status == 200 else {"type": "error", "status": status, **reply})
            except Exception:
                app.logger.exception("streamed answer failed")
                events.put({"type": "error", "status": 500, "error": "Something went wrong. Please try again."})
            finally:
                db.session.remove()
                release()
                events.put(None)

    threading.Thread(target=work, name="answer", daemon=True).start()

    def lines():
        while True:
            try:
                event = events.get(timeout=15)
            except queue.Empty:
                yield "\n"  # keeps proxies from closing a quiet connection
                continue
            if event is None:
                return
            yield json.dumps(event, ensure_ascii=False) + "\n"

    return Response(lines(), mimetype="application/x-ndjson",
                    headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@chat_bp.post("/chat")
@limited(20, 60)
def chat():
    payload = body()
    question = text(payload, "question").strip()
    if not question:
        return jsonify({"error": "Missing 'question'"}), 400
    if len(question) > MAX_QUESTION_LENGTH:
        return jsonify({"error": f"Please keep a question under {MAX_QUESTION_LENGTH} characters."}), 400

    if current_app.extensions.get("hybrid_index") is None:
        return jsonify({"error": "RAG index is not initialized on this server"}), 503

    reader = current_user if current_user.is_authenticated else None
    if site_settings.get("maintenance") and not (reader and reader.is_admin):
        return jsonify({"error": "paused", "message": "Grantha is resting for a little while. The library, the map and the "
                                                      "legends are all open; questions will be back soon."}), 503

    if gate.closed_to(reader):
        return gate.refusal()
    mode = payload.get("mode")
    mode = mode if mode in plans.MODE_CREDITS else None
    tier = site_settings.tier_of(reader)
    if mode and not site_settings.get(f"council_{tier}") and not (reader and reader.is_admin):
        return jsonify({"error": "plan_needed", "message": "Councils and the full Sabha aren't part of your plan. Any single guide will gladly answer."}), 403

    slots = current_app.extensions["chat_slots"]
    if not slots.acquire(blocking=False):
        resp = jsonify({"error": "busy", "message": "Many readers are asking at once. Please try again in a moment."})
        resp.headers["Retry-After"] = "5"
        return resp, 503

    streaming = False
    try:
        new_guest_cookie = guest_id = receipt = None
        if reader:
            owner = {"user_id": reader.id}
            price = plans.price_of(reader, payload.get("model"), mode)
            receipt = plans.spend(reader, price)
            if not receipt:
                usage = plans.usage(reader)
                when = "this month" if usage["period"] == "month" else "today"
                return jsonify({
                    "error": "limit_reached", "usage": usage,
                    "message": f"You've used {when}'s credits." if not usage["remaining"] else
                               f"This would take {price} credits, and you have {usage['remaining']} left {when}. One guide costs 1.",
                }), 429
        else:
            gs, is_new = _get_or_create_guest_session()
            guest_id = gs.id
            new_guest_cookie = guest_id if is_new else None
            owner = {"guest_session_id": guest_id}
            if not _take_guest_question(gs):
                return jsonify({
                    "error": "guest_limit_reached",
                    "message": f"You've used all {site_settings.get('guest_limit')} free questions as a guest. Sign in to keep "
                               "chatting — this conversation will be saved to your account.",
                    "guest": gs.to_public_dict(),
                }), 403
            if not plans.take(f"net:{address_key()}", utcnow().strftime("%Y-%m-%d"), 1, site_settings.get("guest_network_daily")):
                _return_guest_question(guest_id)
                return jsonify({
                    "error": "guest_limit_reached", "guest": gs.to_public_dict(),
                    "message": "Many guests have asked from your network today. Sign in, and you'll have your own questions.",
                }), 403

        conversation = _conversation_id(payload.get("conversation_id"))
        earlier = Message.query.filter_by(**owner)
        if conversation:
            earlier = earlier.filter_by(conversation_id=conversation)
        recent = earlier.order_by(Message.created_at.desc(), Message.id.desc()).limit(
            site_settings.get(f"memory_{tier}")).all()
        history = [{"role": m.role, "content": m.content} for m in reversed(recent)]

        db.session.add(Message(role="user", content=question, conversation_id=conversation, **owner))
        db.session.commit()

        job = {
            "question": question, "history": history, "owner": owner, "guest_id": guest_id, "receipt": receipt,
            "conversation": conversation, "suggested": payload.get("suggested") is True,
            "options": {
                "agent_id": payload.get("agent"),
                "persona_id": payload.get("persona"),
                "council": mode == "council",
                "full_sabha": mode == "sabha",
                "model": plans.choice_for(reader, payload.get("model")).model,
                "style": {"lenses": site_settings.get("lenses"), "length": site_settings.get("answer_length"),
                          "humour": site_settings.get("humour")},
            },
        }
        if payload.get("stream"):
            resp = _stream(job, slots.release)
            streaming = True  # the worker now owns the slot
        else:
            reply, status = _answer_and_save(job)
            resp = jsonify(reply)
            resp.status_code = status
        if new_guest_cookie:
            _set_guest_cookie(resp, new_guest_cookie)
        return resp
    finally:
        if not streaming:
            slots.release()


@chat_bp.post("/chat/clear")
def clear_chat():
    """Deletes one conversation (`{conversation_id}`), or all of the caller's messages."""
    # Clearing the visible transcript doesn't reset a guest's free-question
    # quota — message_count is left untouched deliberately.
    owner, _ = _current_owner()
    if owner:
        query = Message.query.filter_by(**owner)
        conversation = (request.get_json(silent=True) or {}).get("conversation_id")
        if conversation:
            query = _in_conversation(query, conversation)
        # SQLite can hand a deleted message's id to a new one, so its feedback has to go with it.
        ids = query.with_entities(Message.id)
        Feedback.query.filter(Feedback.message_id.in_(ids.scalar_subquery())).delete(synchronize_session=False)
        query.delete(synchronize_session=False)
        db.session.commit()
    return jsonify({"ok": True})


@chat_bp.post("/chat/feedback")
@limited(60, 60)
def give_feedback():
    """`{message_id, rating: "up" | "down" | null, comment?}` on one of the caller's own answers.
    Sending it again replaces it; a null rating takes it back."""
    payload = body()
    rating, comment = payload.get("rating"), payload.get("comment")
    if rating not in ("up", "down", None) or not isinstance(comment, (str, type(None))):
        return jsonify({"error": "rating must be 'up', 'down' or null"}), 400
    owner, _ = _current_owner()
    message = _own_answer(payload.get("message_id"), owner)
    if not message:
        return jsonify({"error": "No such answer"}), 404

    entry = message.feedback
    if rating is None:
        if entry:
            db.session.delete(entry)
    else:
        if not entry:
            entry = Feedback(message_id=message.id)
            db.session.add(entry)
        entry.rating = rating
        entry.comment = (comment or "").strip()[:MAX_COMMENT_LENGTH] or None
    db.session.commit()
    return jsonify({"ok": True})


def ingest_pdfs_into_vectorstore(pdf_paths, vectorstore):
    from src.ingestion import ingest_pdfs_into_vectorstore as ingest_pdfs  # loads PyTorch: only when needed

    return ingest_pdfs(pdf_paths, vectorstore)


@chat_bp.post("/ingest")
@power_required("library")
def ingest():
    """Upload PDFs into the index. Admins only: whatever is added here becomes searchable by every reader."""
    request.max_content_length = current_app.config["MAX_UPLOAD_LENGTH"]
    files = request.files.getlist("files")
    if not files:
        return jsonify({"error": "No files uploaded. Use form-data key 'files'."}), 400

    vectorstore = current_app.extensions.get("vectorstore")
    hybrid_index = current_app.extensions.get("hybrid_index")
    if vectorstore is None or hybrid_index is None:
        return jsonify({"error": "RAG index is not initialized on this server"}), 503

    pdf_paths = []
    with tempfile.TemporaryDirectory() as td:
        for f in files:
            name = f.filename or ""
            if not name.lower().endswith(".pdf"):
                return jsonify({"error": f"Only PDF supported. Got: {name}"}), 400
            if f.stream.read(5) != b"%PDF-":
                return jsonify({"error": f"{name} isn't really a PDF"}), 400
            f.stream.seek(0)
            # The name comes from outside: "../../app.py" must stay a name, not become a path.
            path = os.path.join(td, secure_filename(name) or "upload.pdf")
            f.save(path)
            pdf_paths.append(path)

        doc_count, chunk_count = ingest_pdfs_into_vectorstore(pdf_paths, vectorstore)

    # New chunks just landed in Chroma — rebuild the in-memory BM25 side of
    # the hybrid index so keyword search can find them immediately too.
    hybrid_index.refresh()
    accounts.log("ingest", current_user.email, ", ".join(os.path.basename(p) for p in pdf_paths))

    return jsonify({"ok": True, "pages_loaded": doc_count, "chunks_indexed": chunk_count})
