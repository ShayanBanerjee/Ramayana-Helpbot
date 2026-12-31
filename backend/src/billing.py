"""Pro subscriptions through Razorpay.

The reader pays on Razorpay's own page, so no card or UPI detail touches this server. What makes
somebody Pro is only Razorpay's signed message that money arrived, never the browser saying so. Until
the four RAZORPAY_ keys are in .env, everything here says plainly that Pro can't be bought yet.
"""
import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import requests
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required

from src import plans, site_settings
from src.extensions import db
from src.models import Payment, Subscription, User, utcnow
from src.security import limited

billing_bp = Blueprint("billing", __name__)

API = "https://api.razorpay.com/v1"
KEYS = ("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_PLAN_ID", "RAZORPAY_WEBHOOK_SECRET")
MONTHS = 60  # Razorpay needs an end; the reader can stop whenever they like
GRACE = timedelta(days=3)  # a renewal can take a day or two to go through
LIVE = ("created", "authenticated", "active", "pending", "halted")


class Unavailable(Exception):
    pass


def ready() -> bool:
    return all(current_app.config.get(key) for key in KEYS)


def _razorpay(method: str, path: str, data: dict = None) -> dict:
    config = current_app.config
    try:
        resp = requests.request(method, API + path, json=data, timeout=15,
                                auth=(config["RAZORPAY_KEY_ID"], config["RAZORPAY_KEY_SECRET"]))
        resp.raise_for_status()
        return resp.json()
    except (requests.RequestException, ValueError) as error:
        current_app.logger.error("Razorpay %s %s failed: %s", method, path, error)
        raise Unavailable from error


def _live(user):
    return Subscription.query.filter(Subscription.user_id == user.id, Subscription.status.in_(LIVE)).order_by(
        Subscription.created_at.desc()).all()


@billing_bp.get("")
def overview():
    """What each plan offers, and the caller's own."""
    mine = None
    if current_user.is_authenticated:
        paying = next((s for s in _live(current_user) if s.status != "created"), None)
        mine = {
            "usage": plans.usage(current_user), "renews": bool(paying),
            "until": current_user.pro_until.isoformat() if current_user.is_pro else None,
        }
    return jsonify({
        "can_buy": ready(), "price_inr": site_settings.get("pro_price_inr"), "guest_limit": site_settings.get("guest_limit"),
        "member_daily": site_settings.get("member_daily"), "pro_monthly": site_settings.get("pro_monthly"),
        "choices": [{"id": c.id, "name": c.name, "blurb": c.blurb, "credits": c.credits} for c in plans.CHOICES.values()],
        "modes": plans.MODE_CREDITS, "mine": mine,
    })


@billing_bp.post("/checkout")
@login_required
@limited(10, 3600)
def checkout():
    """Returns the address of Razorpay's page, where the reader approves the subscription."""
    if not ready():
        return jsonify({"error": "Pro isn't on sale yet."}), 503
    if any(s.status != "created" for s in _live(current_user)):
        return jsonify({"error": "You already have a subscription."}), 409
    try:
        # The price on our page and the price on theirs are kept in two places. Never charge the wrong one.
        plan = _razorpay("GET", f"/plans/{current_app.config['RAZORPAY_PLAN_ID']}")
        if (plan["item"]["amount"], plan["item"]["currency"]) != (site_settings.get("pro_price_inr") * 100, "INR"):
            current_app.logger.error("The Razorpay plan's amount differs from pro_price_inr, so nothing is sold.")
            return jsonify({"error": "Pro can't be bought at this moment. Please try again later."}), 503
        made = _razorpay("POST", "/subscriptions", {
            "plan_id": current_app.config["RAZORPAY_PLAN_ID"], "total_count": MONTHS, "quantity": 1,
        })
    except Unavailable:
        return jsonify({"error": "The payment service didn't answer. Nothing was charged. Please try again."}), 502
    db.session.add(Subscription(id=made["id"], user_id=current_user.id, status="created"))
    db.session.commit()
    return jsonify({"url": made["short_url"]})


@billing_bp.post("/cancel")
@login_required
def cancel():
    """Stops the renewal. What has been paid for stays."""
    try:
        for sub in _live(current_user):
            if sub.status == "created":
                continue
            at_end = sub.status == "active"
            _razorpay("POST", f"/subscriptions/{sub.id}/cancel", {"cancel_at_cycle_end": at_end})
            sub.status = "ending" if at_end else "cancelled"
            db.session.commit()
    except Unavailable:
        return jsonify({"error": "The payment service didn't answer, so your subscription is unchanged. Please try again."}), 502
    return jsonify({"ok": True})


def stop_now(user) -> None:
    """Before an account goes, so that nobody is charged for one that no longer exists."""
    for sub in Subscription.query.filter(Subscription.user_id == user.id, Subscription.status.in_((*LIVE, "ending"))).all():
        try:
            _razorpay("POST", f"/subscriptions/{sub.id}/cancel", {"cancel_at_cycle_end": False})
        except Unavailable:
            if sub.status != "created":  # one that was never approved can't charge anybody
                raise
        sub.status = "cancelled"
        db.session.commit()


def _time(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).replace(tzinfo=None) if seconds else None


@billing_bp.post("/webhook")
def webhook():
    """Razorpay's own word that something happened. Safe to receive twice, late, or out of order."""
    secret = current_app.config["RAZORPAY_WEBHOOK_SECRET"]
    # Over the bytes as they came: parsing and writing them again could change them.
    expected = hmac.new(secret.encode(), request.get_data(), hashlib.sha256).hexdigest()
    if not secret or not hmac.compare_digest(expected.encode(), request.headers.get("X-Razorpay-Signature", "").encode()):
        return jsonify({"error": "Bad signature"}), 400

    data = request.get_json(force=True)
    kind = data.get("event", "")
    parts = {name: part.get("entity", {}) for name, part in (data.get("payload") or {}).items()}

    if kind.startswith("refund.") and "refund" in parts:
        paid = db.session.get(Payment, parts["refund"].get("payment_id"))
        if paid and kind == "refund.processed":
            whole = (parts.get("payment") or {}).get("amount_refunded")
            paid.refunded = min(paid.amount, whole if whole is not None else parts["refund"]["amount"])
            db.session.commit()
        return jsonify({"ok": True})

    entity = parts.get("subscription")
    sub = db.session.get(Subscription, entity.get("id")) if entity else None
    if sub is None:
        return jsonify({"ok": True})  # not one of ours, and an error would only make them try again
    # "ending" is our own note that the reader has cancelled; Razorpay calls it active until it ends.
    if not (sub.status == "ending" and entity.get("status") == "active"):
        sub.status = entity.get("status") or sub.status
    paid = parts.get("payment")
    if kind == "subscription.charged" and paid and paid.get("status") == "captured":
        if db.session.get(Payment, paid["id"]) is None:
            db.session.add(Payment(id=paid["id"], subscription_id=sub.id, user_id=sub.user_id, amount=paid["amount"],
                                   currency=paid["currency"], created_at=_time(paid.get("created_at")) or utcnow()))
        end = _time(entity.get("current_end"))
        user = db.session.get(User, sub.user_id) if sub.user_id else None
        if end:
            sub.current_end = max(end, sub.current_end or end)
        if user and end:
            user.pro_until = max(end + GRACE, user.pro_until or end)
    db.session.commit()
    return jsonify({"ok": True})
