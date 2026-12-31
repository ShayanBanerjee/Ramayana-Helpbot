"""What happens to an account besides signing in: its record of sign-ins, its data, and its removal."""
import hashlib
import json
import re
import secrets
from datetime import timedelta

from flask import current_app, request

from src.extensions import db
from src.models import (
    Discount, Event, Feedback, GuestSession, Identity, LoginEvent, Message, Payment, Redemption, ResetToken, Subscription,
    UsageCounter, User, Visit, utcnow,
)
from src.security import network

MIN_PASSWORD, MAX_PASSWORD = 8, 128  # hashing a novel would tie up a thread
RESET_HOURS = 24
_COMMON = {
    "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwertyuiop", "qwerty123",
    "iloveyou", "11111111", "00000000", "jaishreeram", "jaishriram", "ramayana", "letmein123", "admin123", "welcome123",
}


def log(kind: str, actor: str = None, detail: str = None) -> None:
    db.session.add(Event(kind=kind, actor=actor, detail=(detail or "")[:2000] or None))
    db.session.commit()


def password_problem(password: str, email: str):
    if len(password) < MIN_PASSWORD:
        return f"Password must be at least {MIN_PASSWORD} characters"
    if len(password) > MAX_PASSWORD:
        return f"Password can be at most {MAX_PASSWORD} characters"
    plain = password.lower()
    if plain in _COMMON or plain in (email.lower(), email.split("@")[0].lower()) or len(set(plain)) < 3:
        return "That password is one of the first anyone would guess. Please choose another."
    return None


def device() -> str:
    """"Chrome on Android" is what a reader can recognise; the full user agent is not kept."""
    agent = request.headers.get("User-Agent", "")
    browser = next((name for mark, name in (
        ("Edg", "Edge"), ("OPR", "Opera"), ("SamsungBrowser", "Samsung Internet"), ("Firefox", "Firefox"), ("FxiOS", "Firefox"),
        ("Chrome", "Chrome"), ("CriOS", "Chrome"), ("Safari", "Safari"),
    ) if mark in agent), "A browser")
    system = next((name for mark, name in (
        ("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Windows", "Windows"), ("Mac OS", "Mac"), ("Linux", "Linux"),
    ) if mark in agent), "an unknown device")
    return f"{browser} on {system}"


def note_sign_in(user: User, method: str) -> None:
    user.last_seen_at = utcnow()
    db.session.add(LoginEvent(user_id=user.id, method=method, device=device(), network=network()))
    LoginEvent.query.filter(LoginEvent.created_at < utcnow() - timedelta(days=90)).delete(synchronize_session=False)
    db.session.commit()


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def make_reset_link(user: User) -> str:
    """The site sends no email, so a superuser passes this on. In the fragment, which browsers never send
    to a server, so it can't end up in an access log."""
    ResetToken.query.filter((ResetToken.user_id == user.id) | (ResetToken.expires_at < utcnow())).delete(synchronize_session=False)
    token = secrets.token_urlsafe(32)
    db.session.add(ResetToken(token_hash=_hash(token), user_id=user.id, expires_at=utcnow() + timedelta(hours=RESET_HOURS)))
    db.session.commit()
    return f"{current_app.config['FRONTEND_URL']}/#reset={token}"


def user_for_reset(token: str):
    row = db.session.get(ResetToken, _hash(token)) if token else None
    return db.session.get(User, row.user_id) if row and row.expires_at > utcnow() else None


def set_password(user: User, password: str) -> None:
    """Also signs out every device and spends any reset link."""
    user.set_password(password)
    user.sign_out_everywhere()
    ResetToken.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    db.session.commit()


def export(user: User) -> dict:
    """Everything the site holds about one reader."""
    return {
        "account": {
            "email": user.email, "name": user.name, "created": str(user.created_at), "avatar_url": user.avatar_url,
            "signs_in_with": [*(["password"] if user.password_hash else []), *(i.provider for i in user.identities)],
            "pro_until": str(user.pro_until) if user.pro_until else None, "preferences": user.prefs,
        },
        "sign_ins": [{"time": str(e.created_at), "method": e.method, "device": e.device, "network": e.network}
                     for e in LoginEvent.query.filter_by(user_id=user.id)],
        "visits": [{"first": str(v.first_seen), "latest": str(v.last_seen), "times": v.times, "device": v.device,
                    "address": v.address or v.network} for v in Visit.query.filter_by(user_id=user.id)],
        "gifts": [{"time": str(r.created_at), "code": code} for r, code in db.session.query(Redemption, Discount.code).outerjoin(
            Discount, Discount.id == Redemption.discount_id).filter(Redemption.user_id == user.id)],
        "limits": {"asking_paused_until": str(user.restricted_until) if user.is_restricted else None, "own_credits": user.credit_limit},
        "payments": [{"time": str(p.created_at), "amount": p.amount / 100, "refunded": p.refunded / 100, "currency": p.currency}
                     for p in Payment.query.filter_by(user_id=user.id)],
        "messages": [{
            "time": str(m.created_at), "conversation": m.conversation_id, "from": m.role, "text": m.content, "saved": bool(m.saved),
            "sources": [{"book": s.get("source_file"), "page": s.get("page")} for s in json.loads(m.sources_json or "[]")],
            "feedback": m.feedback.to_public_dict() if m.feedback else None,
        } for m in Message.query.filter_by(user_id=user.id).order_by(Message.id)],
    }


def delete(user: User) -> None:
    """Removes the reader and everything they wrote. Payments stay, with no name on them, because the
    law asks a business to keep its accounts."""
    ids = Message.query.filter_by(user_id=user.id).with_entities(Message.id)
    Feedback.query.filter(Feedback.message_id.in_(ids.scalar_subquery())).delete(synchronize_session=False)
    for model in (Message, Identity, LoginEvent, ResetToken, Visit, Redemption):
        model.query.filter_by(user_id=user.id).delete(synchronize_session=False)
    UsageCounter.query.filter_by(who=f"user:{user.id}").delete(synchronize_session=False)
    GuestSession.query.filter_by(claimed_by_user_id=user.id).delete(synchronize_session=False)
    for model in (Payment, Subscription):
        model.query.filter_by(user_id=user.id).update({model.user_id: None}, synchronize_session=False)
    Event.query.filter_by(actor=user.email).update({Event.actor: "deleted account"}, synchronize_session=False)
    User.query.filter_by(id=user.id).delete(synchronize_session=False)
    db.session.commit()
    db.session.expire_all()


def clean_prefs(raw) -> dict:
    """Only what the page knows how to use; anything else is dropped."""
    allowed = {"theme": ("light", "dark", "system"), "answer_model": ("quick", "thoughtful", "deep"),
               "text_size": ("normal", "large"), "calm": (True, False)}
    if not isinstance(raw, dict):
        return {}
    return {k: raw[k] for k, choices in allowed.items() if k in raw and raw[k] in choices}


def tidy_name(name: str) -> str:
    return re.sub(r"\s+", " ", name).strip()[:80]
