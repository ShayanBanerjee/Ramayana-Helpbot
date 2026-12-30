from functools import wraps

from flask import jsonify
from flask_login import current_user, login_required


def admin_required(fn):
    """Gate a view to users whose email is in ADMIN_EMAILS (see
    src/config.py). Stacks on top of login_required so an unauthenticated
    caller gets the usual 401 (via the app-wide unauthorized_handler) before
    admin status is even checked.
    """

    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if not current_user.is_admin:
            return jsonify({"error": "Admin access required"}), 403
        return fn(*args, **kwargs)

    return wrapper
