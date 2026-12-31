"""Signing up, signing in, and looking after an account.

Two rules keep accounts safe. A provider account is matched by the provider's own id for the person, not
by email. And because a password sign-up never proves who owns an address, the first time Google
vouches for that address any password set earlier is thrown away: otherwise somebody could register
your address first and wait for you to join them.
"""
import base64
import hashlib
import hmac
import json
import re
import secrets
from datetime import datetime, timezone

from authlib.integrations.base_client.errors import OAuthError
from flask import Blueprint, Response, current_app, jsonify, redirect, request, session, url_for
from flask_login import current_user, login_required, login_user, logout_user
from requests.exceptions import RequestException
from werkzeug.security import check_password_hash, generate_password_hash

from src import accounts, billing, gate, plans, site_settings
from src.chat import GUEST_COOKIE_NAME, load_guest_session
from src.extensions import db, oauth
from src.models import Event, Identity, LoginEvent, Message, User
from src.security import body, limited, text, too_many
from src.superuser import superuser_email
from src.superuser import sync as sync_superuser

auth_bp = Blueprint("auth", __name__)

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
# Checked when there is no such account, so that a wrong address takes as long as a wrong password.
_NOBODY = generate_password_hash(secrets.token_hex(16))


def _claim_guest_session_for(user: User) -> bool:
    """If the caller has an unclaimed guest session, hand its messages over
    to the newly-authenticated user and mark it claimed (kept, not deleted,
    as an audit trail of the temporary-to-permanent handoff).

    Reassigns rows one at a time rather than a bulk UPDATE: with only a handful
    of rows involved, clarity wins, and it sidesteps any
    ambiguity about bulk-update ordering against the single-owner CHECK
    constraint (each row's user_id/guest_session_id flip happens atomically
    together in the same object, never a state with both or neither set).

    Returns True if a session was claimed (caller should clear the cookie).
    """
    gs = load_guest_session()
    if gs is None:
        return False
    user_id = user.id  # read now: loading it inside the loop would save a message with no owner

    for m in Message.query.filter_by(guest_session_id=gs.id).all():
        m.guest_session_id = None
        m.user_id = user_id

    gs.claimed_by_user_id = user_id
    gs.claimed_at = datetime.now(timezone.utc)
    db.session.commit()
    return True


def _sign_in(user: User, resp_for, method: str, remember: bool):
    """The one way in. `resp_for()` builds the reply once the user is signed in."""
    login_user(user, remember=remember)
    accounts.note_sign_in(user, method)
    claimed = _claim_guest_session_for(user)
    resp = resp_for()
    if claimed:
        resp.delete_cookie(GUEST_COOKIE_NAME)
    return resp


def _stay_signed_in(user: User) -> None:
    """After a change that signs out every device, this one carries on."""
    login_user(user, remember=current_app.config["REMEMBER_COOKIE_NAME"] in request.cookies)


def _reserved(email: str) -> bool:
    return email == superuser_email() or email in current_app.config["ADMIN_EMAILS"]


@auth_bp.post("/signup")
@limited(10, 3600)
def signup():
    payload = body()
    name = accounts.tidy_name(text(payload, "name"))
    email = text(payload, "email").strip().lower()
    password = text(payload, "password")

    if not site_settings.get("signups_open"):
        return jsonify({"error": "New accounts are closed for now. You can still read and ask as a guest."}), 403
    if gate.closed_to():
        return gate.refusal()
    if not name or not email or not password:
        return jsonify({"error": "name, email and password are required"}), 400
    if len(email) > 254 or not _EMAIL_RE.match(email):
        return jsonify({"error": "Invalid email address"}), 400
    problem = accounts.password_problem(password, email)
    if problem:
        return jsonify({"error": problem}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists"}), 409
    # Nothing here proves who owns an address, and an admin reads every conversation.
    if _reserved(email):
        return jsonify({"error": "This address is reserved for the site's administrators"}), 403

    user = User(email=email, name=name, provider="local")
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    resp = _sign_in(user, lambda: jsonify({"user": user.to_public_dict()}), "password", payload.get("remember") is True)
    return resp, 201


@auth_bp.post("/login")
@limited(40, 900)
def login():
    payload = body()
    email = text(payload, "email").strip().lower()
    password = text(payload, "password")[: accounts.MAX_PASSWORD + 1]
    # Per account as well as per address, so that guesses spread over many machines are slowed too.
    slow_down = too_many("login:account", 10, 900, f"{email}|{request.remote_addr}") or too_many("login:any", 60, 900, email)
    if slow_down:
        return slow_down

    if email and email == superuser_email():
        sync_superuser()  # picks up a password changed in .env since the last login

    user = User.query.filter_by(email=email).first()
    if not user or not user.password_hash:
        check_password_hash(_NOBODY, password)
        return jsonify({"error": "Invalid email or password"}), 401
    if not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401
    if user.disabled:
        return jsonify({"error": "This account has been closed by the site's administrators."}), 403
    return _sign_in(user, lambda: jsonify({"user": user.to_public_dict()}), "password", payload.get("remember") is True)


@auth_bp.post("/logout")
@login_required
def logout():
    logout_user()
    return jsonify({"ok": True})


@auth_bp.post("/reset")
@limited(10, 3600)
def reset_password():
    """`{token, password}` from a one-time link made by a superuser."""
    payload = body()
    user = accounts.user_for_reset(text(payload, "token"))
    if not user or user.disabled:
        return jsonify({"error": "This link has expired or was already used. Please ask for a new one."}), 400
    password = text(payload, "password")
    problem = accounts.password_problem(password, user.email)
    if problem:
        return jsonify({"error": problem}), 400
    accounts.set_password(user, password)
    return _sign_in(user, lambda: jsonify({"user": user.to_public_dict()}), "reset link", False)


# ---------- the account itself ----------


@auth_bp.get("/me")
def me():
    if not current_user.is_authenticated:
        return jsonify({"user": None}), 200
    return jsonify({"user": current_user.to_public_dict(), "usage": plans.usage(current_user)})


@auth_bp.patch("/me")
@login_required
def update_me():
    payload = body()
    if "name" in payload:
        name = accounts.tidy_name(text(payload, "name"))
        if not name:
            return jsonify({"error": "Please keep a name, any name."}), 400
        current_user.name = name
    if "prefs" in payload:
        current_user.prefs_json = json.dumps({**current_user.prefs, **accounts.clean_prefs(payload["prefs"])})
    db.session.commit()
    return jsonify({"user": current_user.to_public_dict()})


def _confirmed(payload) -> bool:
    """For what can't be undone: the password again, or the email typed out by those who have none."""
    if current_user.password_hash:
        return current_user.check_password(text(payload, "password")[: accounts.MAX_PASSWORD + 1])
    return text(payload, "email").strip().lower() == current_user.email.lower()


@auth_bp.post("/password")
@login_required
@limited(10, 900)
def change_password():
    payload = body()
    if current_user.email.lower() == superuser_email():
        return jsonify({"error": "This account's password lives in backend/.env. Change it there."}), 400
    if current_user.password_hash and not current_user.check_password(text(payload, "current")[: accounts.MAX_PASSWORD + 1]):
        return jsonify({"error": "That isn't your current password"}), 403
    password = text(payload, "password")
    problem = accounts.password_problem(password, current_user.email)
    if problem:
        return jsonify({"error": problem}), 400
    user = db.session.get(User, current_user.id)
    accounts.set_password(user, password)
    _stay_signed_in(user)
    return jsonify({"user": user.to_public_dict()})


@auth_bp.post("/logout-everywhere")
@login_required
def logout_everywhere():
    """Signs out every device but this one."""
    user = db.session.get(User, current_user.id)
    user.sign_out_everywhere()
    db.session.commit()
    _stay_signed_in(user)
    return jsonify({"ok": True})


@auth_bp.get("/activity")
@login_required
def activity():
    rows = LoginEvent.query.filter_by(user_id=current_user.id).order_by(LoginEvent.id.desc()).limit(10)
    return jsonify({"sign_ins": [{"time": e.created_at.isoformat(), "method": e.method, "device": e.device, "network": e.network} for e in rows]})


@auth_bp.get("/export")
@login_required
@limited(10, 3600)
def export_me():
    data = json.dumps(accounts.export(current_user), ensure_ascii=False, indent=2)
    return Response(data, mimetype="application/json", headers={"Content-Disposition": "attachment; filename=my-grantha.json"})


@auth_bp.delete("/me")
@login_required
@limited(10, 900)
def delete_me():
    if not _confirmed(body()):
        return jsonify({"error": "That doesn't match, so nothing was deleted."}), 403
    if current_user.email.lower() == superuser_email():
        return jsonify({"error": "This account comes from backend/.env. Remove it there first."}), 400
    user = db.session.get(User, current_user.id)
    try:
        billing.stop_now(user)
    except billing.Unavailable:
        return jsonify({"error": "We couldn't reach the payment service to end your subscription, so nothing was deleted. Please try again."}), 502
    logout_user()
    accounts.delete(user)
    return jsonify({"ok": True})


# ---------- Google and Facebook ----------


@auth_bp.get("/providers")
def providers():
    return jsonify({name: name in oauth._registry for name in ("google", "facebook")})


def _back(**query):
    """To the site, with a word about how it went. Only fixed values, so nothing can be injected."""
    pairs = "&".join(f"{k}={v}" for k, v in query.items())
    return redirect(f"{current_app.config['FRONTEND_URL']}/?{pairs}")


def _begin(provider: str, client):
    if provider not in oauth._registry:
        return jsonify({"error": f"{provider.title()} login is not configured on this server"}), 503
    session["oauth_remember"] = request.args.get("remember") == "1"
    session.pop("oauth_link", None)
    if request.args.get("link") == "1" and current_user.is_authenticated:
        session["oauth_link"] = current_user.get_id()
    return client().authorize_redirect(url_for(f"auth.{provider}_callback", _external=True))


class Refused(Exception):
    """Carries the code the page shows a message for."""


def _reader_for(provider: str, subject: str, email: str, email_is_verified: bool, name: str, avatar: str) -> User:
    """The account a provider's person belongs to, made or joined if need be."""
    identity = db.session.get(Identity, (provider, subject))
    linking = session.pop("oauth_link", None)
    if linking:
        if not current_user.is_authenticated or current_user.get_id() != linking:
            raise Refused("signed_out")
        if identity and identity.user_id != current_user.id:
            raise Refused("already_linked")
        user = db.session.get(User, current_user.id)
    elif identity:
        return db.session.get(User, identity.user_id)
    else:
        if not email:
            raise Refused(f"{provider}_no_email")
        user = User.query.filter(db.func.lower(User.email) == email).first()
        if user and user.is_staff:
            raise Refused("admin_must_link")  # sign in with the password, then connect it in Settings
        if user and not email_is_verified:
            raise Refused("sign_in_first")
        if user and user.password_hash and not user.email_verified:
            user.password_hash = None  # set by somebody who never showed the address was theirs
            user.sign_out_everywhere()
        if not user:
            if _reserved(email) and not (email_is_verified and email != superuser_email()):
                raise Refused("reserved")
            if not site_settings.get("signups_open"):
                raise Refused("signups_closed")
            if gate.closed_to():
                raise Refused("restricted")
            user = User(email=email, name=accounts.tidy_name(name) or email.split("@")[0], provider=provider)
            db.session.add(user)
            db.session.flush()
        user.email_verified = bool(user.email_verified or email_is_verified)

    if not identity:
        db.session.add(Identity(provider=provider, subject=subject, user_id=user.id))
    if avatar and avatar.startswith("https://") and len(avatar) <= 1024:
        user.avatar_url = avatar
    db.session.commit()
    return user


def _finish(provider: str, fetch_person):
    if provider not in oauth._registry:
        return _back(auth_error="not_configured")
    if request.args.get("error"):
        return _back(auth_error="cancelled")
    try:
        user = _reader_for(provider, **fetch_person())
    except Refused as refusal:
        return _back(auth_error=refusal)
    except (OAuthError, RequestException, KeyError, ValueError):
        db.session.rollback()
        current_app.logger.exception("%s sign-in failed", provider)
        return _back(auth_error="failed")
    if user.disabled:
        return _back(auth_error="disabled")
    return _sign_in(user, lambda: _back(welcome=provider), provider, session.pop("oauth_remember", False))


@auth_bp.get("/google")
@limited(30, 900)
def google_login():
    return _begin("google", lambda: oauth.google)


@auth_bp.get("/google/callback")
def google_callback():
    def person():
        info = oauth.google.authorize_access_token()["userinfo"]
        return {
            "subject": info["sub"], "email": (info.get("email") or "").lower(),
            "email_is_verified": info.get("email_verified") is True, "name": info.get("name") or "", "avatar": info.get("picture"),
        }
    return _finish("google", person)


@auth_bp.get("/facebook")
@limited(30, 900)
def facebook_login():
    return _begin("facebook", lambda: oauth.facebook)


@auth_bp.get("/facebook/callback")
def facebook_callback():
    def person():
        oauth.facebook.authorize_access_token()
        resp = oauth.facebook.get("me?fields=id,name,email,picture.width(200)")
        resp.raise_for_status()
        info = resp.json()
        # Facebook doesn't say whether it checked the address, so we don't assume it did.
        return {
            "subject": info["id"], "email": (info.get("email") or "").lower(), "email_is_verified": False,
            "name": info.get("name") or "", "avatar": (info.get("picture") or {}).get("data", {}).get("url"),
        }
    return _finish("facebook", person)


@auth_bp.delete("/identities/<provider>")
@login_required
def disconnect(provider):
    mine = [i for i in current_user.identities if i.provider == provider]
    if not mine:
        return jsonify({"error": "Not connected"}), 404
    if not current_user.password_hash and len(current_user.identities) == len(mine):
        return jsonify({"error": "This is your only way in. Set a password first."}), 400
    for identity in mine:
        db.session.delete(identity)
    db.session.commit()
    return jsonify({"user": db.session.get(User, current_user.id).to_public_dict()})


def _signed_by_facebook(signed_request: str):
    """The payload, or None if the signature doesn't hold."""
    def decode(part):
        return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))

    secret = current_app.config["FACEBOOK_CLIENT_SECRET"]
    try:
        signature, payload = signed_request.split(".", 1)
        expected = hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()
        if secret and hmac.compare_digest(decode(signature), expected):
            data = json.loads(decode(payload))
            return data if isinstance(data, dict) else None
    except ValueError:
        pass
    return None


@auth_bp.post("/facebook/deletion")
@limited(60, 3600)
def facebook_deletion():
    """Facebook calls this when somebody removes the app and asks for their data to go too."""
    data = _signed_by_facebook(request.form.get("signed_request", ""))
    if not data or not data.get("user_id"):
        return jsonify({"error": "Bad signature"}), 400
    identity = db.session.get(Identity, ("facebook", str(data["user_id"])))
    if identity:
        user = db.session.get(User, identity.user_id)
        if user.password_hash or len(user.identities) > 1:
            db.session.delete(identity)
            user.avatar_url = None
            db.session.commit()
        else:
            try:
                billing.stop_now(user)
            except billing.Unavailable:
                return jsonify({"error": "Please try again later"}), 503
            accounts.delete(user)
    code = secrets.token_hex(8)
    accounts.log("facebook_deletion", detail=code)
    return jsonify({"url": url_for("auth.deletion_status", code=code, _external=True), "confirmation_code": code})


@auth_bp.get("/deletion/<code>")
def deletion_status(code):
    done = Event.query.filter_by(kind="facebook_deletion", detail=code).first()
    return Response("Your Facebook data has been deleted from Grantha.\n" if done else "No such request.\n",
                    status=200 if done else 404, mimetype="text/plain")
