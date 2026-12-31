"""Money off Pro, and gifts of it.

A percentage lowers what a subscriber pays every month for as long as they stay, through a Razorpay plan
made for that price. A gift is a number of days, needs no payment service, and can be used once by each
reader. One without a code is a sale: everybody gets it without typing anything.
"""
import re
from datetime import timedelta

from sqlalchemy.exc import IntegrityError

from src import finance, roles, site_settings
from src.extensions import db
from src.models import Discount, Redemption, Subscription, User, utcnow


def price_with(percent) -> int:
    """Whole rupees a month."""
    return max(1, round(site_settings.get("pro_price_inr") * (100 - (percent or 0)) / 100))


def usable(row) -> bool:
    return bool(row) and not row.off and (row.until is None or row.until > utcnow()) and (row.max_uses is None or row.used < row.max_uses)


def by_code(code: str):
    row = Discount.query.filter_by(code=(code or "").strip().upper()).first() if (code or "").strip() else None
    return row if usable(row) else None


def sale():
    """The best price open to everybody, or None."""
    running = [d for d in Discount.query.filter(Discount.code.is_(None), Discount.percent.isnot(None)) if usable(d)]
    return max(running, key=lambda d: d.percent, default=None)


def outlook(percent: int) -> dict:
    """What a month of Pro leaves at this discount, against the target."""
    plan = finance.pro_economics(price_with(percent))
    return {**{k: plan[k] for k in ("price", "typical_margin", "worst_margin", "typical_profit", "worst_profit")},
            "target": site_settings.get("margin_target") / 100}


def _whole(value, low, high, name):
    if value is None:
        return None
    if not isinstance(value, int) or isinstance(value, bool) or not low <= value <= high:
        raise ValueError(f"{name}: a whole number from {low} to {high}.")
    return value


def create(data: dict, by: User) -> Discount:
    """`{code?, percent | gift_days, days?, max_uses?, anyway?}`. ValueError with a message if it won't do."""
    code = data.get("code")
    if code is not None and not isinstance(code, str):
        raise ValueError("The code must be text.")
    code = (code or "").strip().upper() or None
    if code and not re.fullmatch(r"[A-Z0-9]{4,24}", code):
        raise ValueError("A code is 4 to 24 letters and numbers.")
    percent = _whole(data.get("percent"), 1, 90, "Percent off")
    gift = _whole(data.get("gift_days"), 1, 366, "Days of Pro")
    if (percent is None) == (gift is None):
        raise ValueError("Choose either a percentage or days of Pro.")
    if gift and not code:
        raise ValueError("A gift needs a code.")
    days = _whole(data.get("days"), 1, 3650, "Days it runs")
    uses = _whole(data.get("max_uses"), 1, 1_000_000, "How many can use it")
    if gift and uses is None:
        raise ValueError("Say how many readers can use a gift: each one costs you a month's answers.")
    if percent and outlook(percent)["worst_profit"] < 0 and data.get("anyway") is not True:
        raise ValueError("At this price you would lose money on a subscriber who uses every credit. Tick the box to go ahead anyway.")
    if not by.is_owner:
        if not code:
            raise ValueError("Only a superuser can start a sale for everybody. Give yours a code.")
        if (percent or 0) > roles.MOST_PERCENT or (gift or 0) > roles.MOST_DAYS or (uses or 0) > roles.MOST_USES or not uses or not days or days > roles.MOST_DAYS:
            raise ValueError(f"An admin's code: up to {roles.MOST_PERCENT}% off or {roles.MOST_DAYS} free days, for up to {roles.MOST_USES} readers, running up to {roles.MOST_DAYS} days.")
        if data.get("anyway"):
            raise ValueError("Only a superuser can sell at a loss.")
    row = Discount(set_by=None if by.is_owner else by.id, code=code, percent=percent, gift_days=gift, max_uses=uses, until=utcnow() + timedelta(days=days) if days else None)
    db.session.add(row)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ValueError("There is already a discount with that code.") from None
    return row


def redeem(user: User, row: Discount) -> str:
    """Gives the days. "" if it worked, otherwise why not. One conditional UPDATE each, so that nobody can
    use a gift twice, or a last one be given to two people."""
    if db.session.get(Redemption, (row.id, user.id)):
        return "You have already used this code."
    days, who = row.gift_days, user.id
    try:
        db.session.add(Redemption(discount_id=row.id, user_id=who))
        db.session.flush()
        left = Discount.query.filter(Discount.id == row.id, db.or_(Discount.max_uses.is_(None), Discount.used < Discount.max_uses))
        if not left.update({Discount.used: Discount.used + 1}, synchronize_session=False):
            db.session.rollback()
            return "Every one of these has been used."
        reader = db.session.get(User, who)
        reader.pro_until = max(reader.pro_until or utcnow(), utcnow()) + timedelta(days=days)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return "You have already used this code."
    return ""


def listing() -> list:
    paying = dict(db.session.query(Subscription.discount_id, db.func.count()).filter(
        Subscription.discount_id.isnot(None), Subscription.status == "active").group_by(Subscription.discount_id))
    return [{
        "id": d.id, "set_by": d.set_by, "code": d.code, "percent": d.percent, "gift_days": d.gift_days, "used": d.used, "max_uses": d.max_uses,
        "until": d.until.isoformat() if d.until else None, "on": usable(d), "off": d.off, "subscribers": paying.get(d.id, 0),
        "price": price_with(d.percent) if d.percent else None,
    } for d in Discount.query.order_by(Discount.id.desc())]
