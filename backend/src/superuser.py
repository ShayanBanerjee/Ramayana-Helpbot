"""The superuser named in .env (SUPERUSER_EMAIL and SUPERUSER_PASSWORD).

The file is the authority and is read again whenever it changes, so editing it changes who the
superuser is, or their password, without a restart. Taking the address out takes the power away.
Only a hash of the password reaches the database. Never log either value.
"""
import logging
import os

from dotenv import dotenv_values
from flask import current_app
from sqlalchemy.exc import IntegrityError

from src.extensions import db

log = logging.getLogger(__name__)

MIN_PASSWORD = 12  # this account can read every conversation
_KEYS = ("SUPERUSER_EMAIL", "SUPERUSER_PASSWORD")


def _read() -> tuple:
    """(email, password), or ("", "") unless both are set and the password is long enough."""
    path = current_app.config.get("ENV_FILE")
    try:
        stamp = os.stat(path).st_mtime_ns if path else None
    except OSError:
        path = stamp = None
    cached = current_app.extensions.get("superuser_env")
    if cached and cached[0] == (path, stamp):
        return cached[1]

    in_file = dotenv_values(path, interpolate=False) if path else {}
    # The file wins over the process's environment, which still holds what the file said at startup.
    email, password = (
        (in_file[k] if k in in_file else current_app.config.get(k)) or "" for k in _KEYS
    )
    email = email.strip().lower()
    if email and len(password) < MIN_PASSWORD:
        log.warning("SUPERUSER_PASSWORD is missing or under %d characters, so there is no .env superuser.", MIN_PASSWORD)
        email = password = ""
    value = (email, password) if email else ("", "")
    current_app.extensions["superuser_env"] = ((path, stamp), value)
    return value


def superuser_email() -> str:
    return _read()[0]


def sync(only_if_changed: bool = False) -> None:
    """Makes the account match .env. Needs an app context."""
    from src.models import User

    email, password = _read()
    version = current_app.extensions["superuser_env"][0]
    if only_if_changed and current_app.extensions.get("superuser_synced") == version:
        return
    current_app.extensions["superuser_synced"] = version
    if not email:
        return
    user = User.query.filter(db.func.lower(User.email) == email).first()
    if user and user.provider == "local" and user.check_password(password):
        return
    if user is None:
        user = User(email=email, name="Superuser")
        db.session.add(user)
    user.provider = "local"
    user.set_password(password)
    try:
        db.session.commit()
    except IntegrityError:  # another worker made it at the same moment
        db.session.rollback()
