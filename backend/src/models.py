import hashlib
import json
from datetime import datetime, timezone

from flask import current_app
from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from src.extensions import db
from src.superuser import superuser_email

GUEST_MESSAGE_LIMIT = 5  # the default; the superuser can change it (`guest_limit` in src/site_settings.py)
GUEST_COOKIE_NAME = "guest_id"


def utcnow() -> datetime:
    """Naive UTC, like the CURRENT_TIMESTAMP that SQLite fills created_at with."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    name = db.Column(db.String(255), nullable=False)
    password_hash = db.Column(db.String(255), nullable=True)  # null for OAuth-only accounts
    avatar_url = db.Column(db.String(1024), nullable=True)
    provider = db.Column(db.String(32), nullable=False, default="local")  # local | google | facebook
    is_superuser = db.Column(db.Boolean, nullable=True)  # set only by scripts/create_superuser.py
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    # True once Google has vouched for the address. A password sign-up proves nothing about it.
    email_verified = db.Column(db.Boolean, nullable=True)
    session_epoch = db.Column(db.Integer, nullable=True)  # +1 signs out every device
    disabled = db.Column(db.Boolean, nullable=True)
    last_seen_at = db.Column(db.DateTime, nullable=True)
    pro_until = db.Column(db.DateTime, nullable=True)  # paid or granted; the plan is simply whether this is ahead
    restricted_until = db.Column(db.DateTime, nullable=True)  # may read, may not ask, until then
    credit_limit = db.Column(db.Integer, nullable=True)  # their own allowance, in place of the plan's
    prefs_json = db.Column(db.Text, nullable=True)
    powers_json = db.Column(db.Text, nullable=True)  # what a superuser lets this account do; see src/roles.py

    messages = db.relationship(
        "Message", foreign_keys="Message.user_id", backref="user", lazy="dynamic", cascade="all, delete-orphan"
    )
    identities = db.relationship("Identity", lazy="selectin", cascade="all, delete-orphan")

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return bool(self.password_hash) and check_password_hash(self.password_hash, raw_password)

    @property
    def is_owner(self) -> bool:
        """A superuser: the one in .env, or one made by scripts/create_superuser.py."""
        return bool(self.is_superuser) or self.email.lower() == superuser_email()

    @property
    def given_powers(self) -> tuple:
        """What this account was given, even while admins are suspended."""
        if self.is_owner or self.email.lower() in current_app.config.get("ADMIN_EMAILS", []):
            return tuple(roles.POWERS)
        given = json.loads(self.powers_json) if self.powers_json else []
        return tuple(p for p in roles.POWERS if p in given)

    @property
    def powers(self) -> tuple:
        """What it may do at this moment."""
        given = self.given_powers
        return given if not given or self.is_owner or not site_settings.get("admins_suspended") else ()

    @property
    def is_admin(self) -> bool:
        return bool(self.powers)

    @property
    def is_staff(self) -> bool:
        """An account worth stealing, suspended or not: no reset link, no joining by email address alone."""
        return bool(self.given_powers)

    @property
    def role(self) -> str:
        return "superuser" if self.is_owner else "admin" if self.is_admin else "reader"

    @property
    def session_stamp(self) -> str:
        """Changes with the password and with the epoch, which signs out every older session."""
        epoch = f":{self.session_epoch}" if self.session_epoch else ""
        return hashlib.sha256(f"{self.password_hash or ''}{epoch}".encode()).hexdigest()[:16]

    def sign_out_everywhere(self) -> None:
        self.session_epoch = (self.session_epoch or 0) + 1

    @property
    def is_active(self) -> bool:  # Flask-Login turns away anyone inactive
        return not self.disabled

    @property
    def is_pro(self) -> bool:
        return bool(self.pro_until and self.pro_until > utcnow())

    @property
    def is_restricted(self) -> bool:
        return bool(self.restricted_until and self.restricted_until > utcnow())

    @property
    def prefs(self) -> dict:
        return json.loads(self.prefs_json) if self.prefs_json else {}

    def get_id(self) -> str:
        return f"{self.id}.{self.session_stamp}"

    def to_public_dict(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "avatar_url": self.avatar_url,
            "provider": self.provider,
            "is_admin": self.is_admin,
            "role": self.role,
            "powers": list(self.powers),
            "plan": "pro" if self.is_pro else "member",
            "pro_until": self.pro_until.isoformat() if self.is_pro else None,
            "has_password": bool(self.password_hash),
            "managed_in_env": self.email.lower() == superuser_email(),
            "identities": [i.provider for i in self.identities],
            "prefs": self.prefs,
        }


class Identity(db.Model):
    """One way of signing in through somebody else. Matched on the provider's own id for the person,
    never on the email address, which can change hands."""

    __tablename__ = "identities"

    provider = db.Column(db.String(16), primary_key=True)
    subject = db.Column(db.String(255), primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, server_default=db.func.now())


class LoginEvent(db.Model):
    """What a reader sees under "Recent sign-ins". The address is kept only roughly, for 90 days."""

    __tablename__ = "login_events"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    method = db.Column(db.String(16), nullable=False)
    device = db.Column(db.String(64), nullable=False)
    network = db.Column(db.String(64), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class ResetToken(db.Model):
    """A one-time link to choose a new password, made by a superuser. Only its hash is stored."""

    __tablename__ = "reset_tokens"

    token_hash = db.Column(db.String(64), primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False)


class GuestSession(db.Model):
    """A temporary, unauthenticated conversation identity.

    Tracked via an opaque id handed to the browser as a plain (non-auth)
    cookie — deliberately NOT a User row, since a guest has supplied no
    credentials and shouldn't be modeled as an account. Capped at
    GUEST_MESSAGE_LIMIT prompts; on signup/login its messages are
    reassigned to the new User (see auth.py's _claim_guest_session) and
    `claimed_by_user_id` is stamped for an audit trail rather than deleting
    the row, so the temporary-to-permanent handoff is itself recorded.
    """

    __tablename__ = "guest_sessions"

    id = db.Column(db.String(36), primary_key=True)  # uuid4 hex
    message_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    claimed_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True, index=True)
    claimed_at = db.Column(db.DateTime, nullable=True)
    address_key = db.Column(db.String(24), nullable=True, index=True)  # joins it to its Visit

    messages = db.relationship(
        "Message", foreign_keys="Message.guest_session_id", backref="guest_session", lazy="dynamic"
    )

    @property
    def remaining(self) -> int:
        return max(0, site_settings.get("guest_limit") - self.message_count)

    def to_public_dict(self) -> dict:
        return {"remaining": self.remaining, "limit": site_settings.get("guest_limit")}


class Message(db.Model):
    __tablename__ = "messages"

    id = db.Column(db.Integer, primary_key=True)
    # Exactly one of these is set — enforced by the CHECK constraint below,
    # not just application logic, so the invariant holds even if a future
    # code path forgets to check it.
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True, index=True)
    guest_session_id = db.Column(db.String(36), db.ForeignKey("guest_sessions.id"), nullable=True, index=True)

    # Minted by the browser, one per visit: reloading the page starts a new conversation while the
    # old one stays under "Recent". NULL on messages from before conversations existed.
    conversation_id = db.Column(db.String(36), nullable=True, index=True)

    role = db.Column(db.String(16), nullable=False)  # "user" | "assistant"
    content = db.Column(db.Text, nullable=False)
    sources_json = db.Column(db.Text, nullable=True)
    meta_json = db.Column(db.Text, nullable=True)  # retrieval metadata: model, search_query, chunk_count, ...
    created_at = db.Column(db.DateTime, server_default=db.func.now(), index=True)

    saved = db.Column(db.Boolean, nullable=True)  # an answer the reader wants to keep at hand

    __table_args__ = (
        db.CheckConstraint(
            "(user_id IS NOT NULL AND guest_session_id IS NULL) OR "
            "(user_id IS NULL AND guest_session_id IS NOT NULL)",
            name="ck_message_single_owner",
        ),
    )

    feedback = db.relationship("Feedback", uselist=False, lazy="selectin", back_populates="message")

    def to_public_dict(self) -> dict:
        return {
            "id": self.id,
            "feedback": self.feedback.to_public_dict() if self.feedback else None,
            "saved": bool(self.saved),
            "role": self.role,
            "content": self.content,
            "sources": json.loads(self.sources_json) if self.sources_json else [],
            "meta": json.loads(self.meta_json) if self.meta_json else None,
            "ts": self.created_at.isoformat() if self.created_at else None,
        }


class Feedback(db.Model):
    """A reader's verdict on one answer: a thumb, and a comment if they have more to say."""

    __tablename__ = "feedback"

    message_id = db.Column(db.Integer, db.ForeignKey("messages.id"), primary_key=True)
    rating = db.Column(db.String(4), nullable=False)  # "up" | "down"
    comment = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, server_default=db.func.now(), index=True)

    message = db.relationship("Message", back_populates="feedback")

    def to_public_dict(self) -> dict:
        return {"rating": self.rating, "comment": self.comment}


class CachedAnswer(db.Model):
    """A ready answer to one of the site's own suggested questions. See src/cache.py."""

    __tablename__ = "cached_answers"

    key = db.Column(db.String(64), primary_key=True)
    answer = db.Column(db.Text, nullable=False)
    sources_json = db.Column(db.Text, nullable=False)
    meta_json = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, index=True)


class AppSetting(db.Model):
    """What the superuser has changed from the defaults. Read and write through src/site_settings.py,
    which knows every setting, its type and its limits."""

    __tablename__ = "app_settings"

    key = db.Column(db.String(64), primary_key=True)
    value = db.Column(db.Text, nullable=False)


class UsageCounter(db.Model):
    """How much one reader or one network has used in one period: ("user:7", "2026-12-31") -> 12."""

    __tablename__ = "usage_counters"

    who = db.Column(db.String(64), primary_key=True)
    period = db.Column(db.String(10), primary_key=True)
    used = db.Column(db.Integer, nullable=False, default=0)


class ModelUsage(db.Model):
    """What the language model was asked to do each day, by model. See src/ledger.py."""

    __tablename__ = "model_usage"

    day = db.Column(db.String(10), primary_key=True)
    model = db.Column(db.String(64), primary_key=True)
    calls = db.Column(db.Integer, nullable=False, default=0)
    input_tokens = db.Column(db.Integer, nullable=False, default=0)
    cached_tokens = db.Column(db.Integer, nullable=False, default=0)  # part of input_tokens
    output_tokens = db.Column(db.Integer, nullable=False, default=0)


class Subscription(db.Model):
    """A Razorpay subscription. No card detail ever reaches this server."""

    __tablename__ = "subscriptions"

    id = db.Column(db.String(64), primary_key=True)  # Razorpay's id
    user_id = db.Column(db.Integer, nullable=True, index=True)  # null once the account is deleted
    status = db.Column(db.String(24), nullable=False)
    discount_id = db.Column(db.Integer, nullable=True)
    current_end = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Payment(db.Model):
    """Money received. Kept, without the reader's name, after an account is deleted: accounts need it."""

    __tablename__ = "payments"

    id = db.Column(db.String(64), primary_key=True)  # Razorpay's id, so a repeated webhook changes nothing
    subscription_id = db.Column(db.String(64), nullable=True, index=True)
    user_id = db.Column(db.Integer, nullable=True, index=True)
    amount = db.Column(db.Integer, nullable=False)  # paise
    refunded = db.Column(db.Integer, nullable=False, default=0)
    currency = db.Column(db.String(3), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)


class Visit(db.Model):
    """Who came, from which address and on what device: one row for each such trio. See src/gate.py,
    which forgets the full address after `address_days` and the whole row after 90 days."""

    __tablename__ = "visits"

    id = db.Column(db.Integer, primary_key=True)
    address_key = db.Column(db.String(24), nullable=False)  # a keyed hash, as in usage_counters
    user_id = db.Column(db.Integer, nullable=False, default=0, index=True)  # 0 is a guest: SQLite lets NULLs repeat
    device = db.Column(db.String(64), nullable=False)
    address = db.Column(db.String(45), nullable=True)
    network = db.Column(db.String(64), nullable=False)
    times = db.Column(db.Integer, nullable=False, default=1)
    first_seen = db.Column(db.DateTime, nullable=False, default=utcnow)
    last_seen = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)

    __table_args__ = (db.UniqueConstraint("address_key", "user_id", "device"),)


class Restriction(db.Model):
    """An address, or a small network, that may read but not ask. See src/gate.py."""

    __tablename__ = "restrictions"

    id = db.Column(db.Integer, primary_key=True)
    cidr = db.Column(db.String(64), nullable=False, unique=True)
    covers = db.Column(db.String(8), nullable=False)  # "guests" | "everyone"
    reason = db.Column(db.String(200), nullable=True)
    until = db.Column(db.DateTime, nullable=True)  # null: until lifted
    set_by = db.Column(db.Integer, nullable=True)  # the admin who may change it again; null: superusers only
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Discount(db.Model):
    """Money off Pro, or days of Pro as a gift. With no code, it is for everybody. See src/discounts.py."""

    __tablename__ = "discounts"

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(24), nullable=True, unique=True)
    percent = db.Column(db.Integer, nullable=True)  # one of these two
    gift_days = db.Column(db.Integer, nullable=True)
    until = db.Column(db.DateTime, nullable=True)
    max_uses = db.Column(db.Integer, nullable=True)
    used = db.Column(db.Integer, nullable=False, default=0)
    off = db.Column(db.Boolean, nullable=False, default=False)
    plan_id = db.Column(db.String(64), nullable=True)  # the Razorpay plan made for it, and what that charges
    plan_amount = db.Column(db.Integer, nullable=True)
    set_by = db.Column(db.Integer, nullable=True)  # as in Restriction
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Redemption(db.Model):
    """Who has used which gift, so that each is given once."""

    __tablename__ = "redemptions"

    discount_id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, primary_key=True, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Event(db.Model):
    """The site's diary: what superusers changed, and answers that failed. Never edited."""

    __tablename__ = "events"

    id = db.Column(db.Integer, primary_key=True)
    kind = db.Column(db.String(32), nullable=False, index=True)
    actor = db.Column(db.String(255), nullable=True)
    detail = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)


from src import roles, site_settings  # noqa: E402  (it needs AppSetting)
