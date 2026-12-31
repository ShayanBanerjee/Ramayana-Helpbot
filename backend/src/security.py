"""Guards that every request passes: where it came from, how big it is, how often, and what the browser
may do with the reply. Who may do what is decided in each route (src/permissions.py)."""
import hashlib
import hmac
import threading
import time
from collections import deque
from functools import wraps
from urllib.parse import urlsplit

from flask import current_app, jsonify, request
from werkzeug.exceptions import BadRequest, HTTPException

# Called by other servers, which send no Origin and prove themselves with a signature instead.
SIGNED = ("/api/billing/webhook", "/api/auth/facebook/deletion")


def body() -> dict:
    """The JSON object sent, or a 400. Lists, numbers and broken JSON are not objects."""
    data = request.get_json(force=True, silent=True)
    if not isinstance(data, dict):
        raise BadRequest("Send a JSON object.")
    return data


def text(data: dict, key: str) -> str:
    value = data.get(key)
    if value is None:
        return ""
    if not isinstance(value, str):
        raise BadRequest(f"'{key}' must be text.")
    return value


def network() -> str:
    """The caller's network, without its last part: enough to recognise, not enough to pin a person."""
    address = request.remote_addr or "?"
    return ":".join(address.split(":")[:4]) + "::" if ":" in address else ".".join(address.split(".")[:3]) + ".x"


def address_key() -> str:
    """The caller's address as a keyed hash, for counters that are written to disk."""
    raw = request.remote_addr or "?"
    if ":" in raw:  # one home gets a whole /64 of IPv6
        raw = ":".join(raw.split(":")[:4])
    return hmac.new(current_app.config["SECRET_KEY"].encode(), raw.encode(), hashlib.sha256).hexdigest()[:24]


class RateLimiter:
    """Counts recent calls in memory, which is exact because the site runs as one process. With more
    than one worker, each would keep its own count."""

    def __init__(self):
        self._calls, self._lock, self._swept = {}, threading.Lock(), 0.0

    def allow(self, key, times: int, seconds: int):
        """0 if allowed, otherwise the seconds to wait."""
        now = time.monotonic()
        with self._lock:
            if now - self._swept > 300:
                self._calls = {k: (window, calls) for k, (window, calls) in self._calls.items() if calls and calls[-1] > now - window}
                self._swept = now
            _, calls = self._calls.setdefault(key, (seconds, deque()))
            while calls and calls[0] <= now - seconds:
                calls.popleft()
            if len(calls) >= times:
                return int(calls[0] + seconds - now) + 1
            calls.append(now)
            return 0


def too_many(name: str, times: int, seconds: int, who: str = None):
    """A 429 response if this caller has done `name` too often, else None."""
    if not current_app.config["RATE_LIMITS"]:
        return None
    wait = current_app.extensions["rate_limiter"].allow((name, who or request.remote_addr), times, seconds)
    if not wait:
        return None
    minutes = -(-wait // 60)
    resp = jsonify({"error": f"Too many tries. Please wait {'a minute' if minutes == 1 else f'{minutes} minutes'} and try again."})
    resp.status_code = 429
    resp.headers["Retry-After"] = str(wait)
    return resp


def limited(times: int, seconds: int):
    def wrap(fn):
        @wraps(fn)
        def inner(*args, **kwargs):
            return too_many(fn.__name__, times, seconds) or fn(*args, **kwargs)
        return inner
    return wrap


def _own_origin(origin: str) -> bool:
    if origin == current_app.config["FRONTEND_URL"].rstrip("/"):
        return True
    host = urlsplit(origin)
    if host.netloc == request.host:
        return True
    return bool(current_app.debug and host.hostname in ("localhost", "127.0.0.1"))


def init_app(app):
    app.extensions["rate_limiter"] = RateLimiter()

    @app.before_request
    def same_site_only():
        # SameSite=Lax already keeps the session cookie out of other sites' POSTs. This also covers
        # old browsers and sibling subdomains.
        if request.method in ("GET", "HEAD", "OPTIONS") or request.path in SIGNED:
            return None
        origin = request.headers.get("Origin")
        if (origin and not _own_origin(origin)) or request.headers.get("Sec-Fetch-Site") == "cross-site":
            return jsonify({"error": "This request came from another site."}), 403
        return None

    @app.after_request
    def harden(resp):
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        resp.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        resp.headers.setdefault("Cache-Control", "no-store")  # nearly everything here is somebody's own
        if app.config["SESSION_COOKIE_SECURE"]:
            resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return resp

    @app.errorhandler(HTTPException)
    def as_json(error):
        if error.response is not None:
            return error
        messages = {404: "Not found", 405: "Method not allowed", 413: "That is too large to send."}
        return jsonify({"error": messages.get(error.code, error.description)}), error.code
