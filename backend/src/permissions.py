"""Guards for the dashboard's routes. Each asks for a login first, so that a stranger gets a 401 and a
reader a 403. What each power means is in src/roles.py."""
from functools import wraps

from flask import jsonify
from flask_login import current_user, login_required


def _guard(may, message):
    def wrap(fn):
        @wraps(fn)
        @login_required
        def inner(*args, **kwargs):
            return fn(*args, **kwargs) if may(current_user) else (jsonify({"error": message}), 403)
        return inner
    return wrap


# Any admin at all, whatever they hold.
admin_required = _guard(lambda user: user.is_admin, "Admin access required")
superuser_required = _guard(lambda user: user.is_owner, "Only a superuser can do this.")


def power_required(*powers):
    """Any one of these is enough. A superuser holds all of them."""
    return _guard(lambda user: any(p in user.powers for p in powers), "This isn't among the powers you were given.")
