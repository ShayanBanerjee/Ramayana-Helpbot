"""Guests, members and Pro: what each may do, and what an answer costs them.

The unit is a credit, about what one plain answer from the quick model costs us. Asking a council or a
stronger model takes more credits because it costs more, so the most a reader can cost is always
their credits times one price. That is what keeps the plan's margin safe (src/finance.py).
"""
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy.exc import IntegrityError

from src import site_settings
from src.extensions import db
from src.llm import settings as llm_settings
from src.models import UsageCounter, utcnow


@dataclass(frozen=True)
class Choice:
    id: str
    name: str
    blurb: str
    model: str  # "" is the model configured in .env
    credits: int


# Credits follow the price per token against gpt-6-luna (PRICES in src/ledger.py).
CHOICES = {c.id: c for c in (
    Choice("quick", "Quick", "Clear and fast. Right for almost everything.", "", 1),
    Choice("thoughtful", "Thoughtful", "A closer reading, for a question with layers.", "gpt-5.6-luna", 3),
    Choice("deep", "Deep", "The strongest reader, for study and hard comparisons.", "gpt-6.1-terra", 10),
)}
MODE_CREDITS = {"council": 4, "sabha": 7}  # model calls each one makes
MEMORY = {"guest": 6, "member": 6, "pro": 20}  # earlier messages a follow-up question can reach back to


def choice_for(user, wanted) -> Choice:
    """Pro readers choose. Everyone else gets the site's own model, whatever they send."""
    if llm_settings().is_local:
        return CHOICES["quick"]
    if user is not None and (user.is_pro or user.is_admin) and wanted in CHOICES:
        return CHOICES[wanted]
    return CHOICES[site_settings.get("answer_model")]


def price_of(user, wanted, mode) -> int:
    """If the superuser gives everyone a stronger model, that is a gift: readers pay as for the quick one."""
    chosen = choice_for(user, wanted)
    own_choice = user is not None and (user.is_pro or user.is_admin) and wanted == chosen.id
    return (chosen.credits if own_choice else 1) * MODE_CREDITS.get(mode, 1)


def _allowance(user):
    """(period, limit, when it starts again)"""
    now = utcnow()
    if user.is_pro:
        following = (now.replace(day=1) + timedelta(days=32)).replace(day=1)
        return now.strftime("%Y-%m"), site_settings.get("pro_monthly"), datetime(following.year, following.month, 1)
    return now.strftime("%Y-%m-%d"), site_settings.get("member_daily"), datetime(now.year, now.month, now.day) + timedelta(days=1)


def take(who: str, period: str, amount: int, limit: int) -> bool:
    """Spends `amount` if it fits. One conditional UPDATE, so that many tabs at once can't overspend."""
    if amount > limit:
        return False
    row = UsageCounter.query.filter_by(who=who, period=period)
    for _ in range(2):
        taken = row.filter(UsageCounter.used + amount <= limit).update(
            {UsageCounter.used: UsageCounter.used + amount}, synchronize_session=False)
        db.session.commit()
        if taken or row.first():
            return bool(taken)
        db.session.add(UsageCounter(who=who, period=period, used=0))
        try:
            db.session.commit()
        except IntegrityError:  # another request made it first
            db.session.rollback()
    return False


def spend(user, amount: int):
    """A receipt to give back if the answer fails, or None if there isn't enough left."""
    period, limit, _ = _allowance(user)
    if user.is_admin:
        limit = 10**9  # counted, never stopped
    receipt = (f"user:{user.id}", period, amount)
    return receipt if take(*receipt, limit) else None


def give_back(receipt) -> None:
    who, period, amount = receipt
    UsageCounter.query.filter_by(who=who, period=period).update(
        {UsageCounter.used: UsageCounter.used - amount}, synchronize_session=False)
    db.session.commit()


def usage(user) -> dict:
    period, limit, resets = _allowance(user)
    used = db.session.query(UsageCounter.used).filter_by(who=f"user:{user.id}", period=period).scalar() or 0
    return {
        "plan": "pro" if user.is_pro else "member", "used": used, "limit": limit, "remaining": max(0, limit - used),
        "resets": resets.isoformat(), "period": "month" if user.is_pro else "day", "unlimited": user.is_admin,
    }


def tidy() -> None:
    """Counters are only needed for the running period; finance keeps a year of them."""
    old = (utcnow() - timedelta(days=366)).strftime("%Y-%m-%d")
    UsageCounter.query.filter(UsageCounter.period < old).delete(synchronize_session=False)
    UsageCounter.query.filter(
        UsageCounter.who.startswith("net:"), UsageCounter.period < (utcnow() - timedelta(days=2)).strftime("%Y-%m-%d")
    ).delete(synchronize_session=False)
    db.session.commit()
