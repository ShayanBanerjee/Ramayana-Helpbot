"""Does Grantha pay for itself?

Money in comes from Razorpay's signed messages; the model's cost from what it reported using. The rest
(tax, fees, server, exchange rate) are settings the superuser keeps up to date. Margins are on
revenue after GST, since the tax was never ours.
"""
import math
from datetime import timedelta

from src import plans, site_settings
from src.extensions import db
from src.ledger import cost_usd
from src.models import Message, ModelUsage, Payment, User, utcnow

# Dollars for one credit, used until there are enough real answers to measure. Deliberately high.
ASSUMED_CREDIT_USD = 0.00075
ENOUGH_ANSWERS = 50
TYPICAL_USE = 0.35  # the share of their credits an average subscriber spends; replace when known


def _share(part, whole):
    return round(part / whole, 3) if whole else None


def plan_economics(price: float, credits: int, credit_inr: float) -> dict:
    """One subscriber, one month: usual use, and every last credit spent."""
    tax = price - price / (1 + site_settings.get("tax_percent") / 100)
    fee = price * site_settings.get("gateway_percent") / 100
    net = price - tax
    typical, worst = credits * credit_inr * TYPICAL_USE, credits * credit_inr
    return {
        "price": price, "tax": round(tax, 2), "fee": round(fee, 2), "net": round(net, 2),
        "typical_cost": round(typical, 2), "worst_cost": round(worst, 2),
        "typical_profit": round(net - fee - typical, 2), "worst_profit": round(net - fee - worst, 2),
        "typical_margin": _share(net - fee - typical, net), "worst_margin": _share(net - fee - worst, net),
    }


def pro_economics(price: float) -> dict:
    """The Pro plan at this price, with credits at what we planned for. For weighing a discount."""
    # A stronger model given to Pro as a matter of course costs more a credit; one they choose costs them more credits.
    credit = ASSUMED_CREDIT_USD * site_settings.get("usd_inr") * plans.CHOICES[site_settings.get("model_pro")].credits
    return plan_economics(price, site_settings.get("pro_monthly"), credit)


def report(days: int) -> dict:
    now = utcnow()
    start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    rate = site_settings.get("usd_inr")
    target = site_settings.get("margin_target") / 100
    by_day = {(start + timedelta(days=i)).strftime("%Y-%m-%d"): {"revenue": 0.0, "model": 0.0} for i in range(days)}

    models, model_cost, unpriced = {}, 0.0, []
    for row in ModelUsage.query.filter(ModelUsage.day >= start.strftime("%Y-%m-%d")):
        usd = cost_usd(row.model, row.input_tokens, row.cached_tokens, row.output_tokens)
        if usd is None:
            unpriced.append(row.model)
        inr = (usd or 0) * rate
        model_cost += inr
        if row.day in by_day:
            by_day[row.day]["model"] += inr
        entry = models.setdefault(row.model, {"model": row.model, "calls": 0, "input_tokens": 0, "output_tokens": 0, "cost": 0.0})
        entry["calls"] += row.calls
        entry["input_tokens"] += row.input_tokens
        entry["output_tokens"] += row.output_tokens
        entry["cost"] += inr

    gross = 0.0
    for paid in Payment.query.filter(Payment.created_at >= start, Payment.currency == "INR"):
        amount = (paid.amount - paid.refunded) / 100
        gross += amount
        day = by_day.get(paid.created_at.strftime("%Y-%m-%d"))
        if day:  # Razorpay's clock can be a moment ahead of ours at midnight
            day["revenue"] += amount
    tax = gross - gross / (1 + site_settings.get("tax_percent") / 100)
    fees = gross * site_settings.get("gateway_percent") / 100
    server = site_settings.get("server_monthly_inr") * days / 30
    net = gross - tax
    profit = net - fees - model_cost - server

    answers = Message.query.filter(Message.role == "assistant", Message.created_at >= start).count()
    measured = model_cost / answers if answers >= ENOUGH_ANSWERS else None
    credit = measured or ASSUMED_CREDIT_USD * rate
    # The worst case never assumes answers are cheaper than we planned for.
    plan = plan_economics(site_settings.get("pro_price_inr"), site_settings.get("pro_monthly"), max(credit, ASSUMED_CREDIT_USD * rate) * plans.CHOICES[site_settings.get("model_pro")].credits)

    # What free readers and the server cost has to be earned by subscribers.
    monthly_free = model_cost * 30 / days
    to_cover = monthly_free + site_settings.get("server_monthly_inr")
    each = plan["net"] * (1 - target) - plan["fee"] - plan["typical_cost"]
    tax_share, fee_share = 1 + site_settings.get("tax_percent") / 100, site_settings.get("gateway_percent") / 100
    room = (1 - target) / tax_share - fee_share
    return {
        "days": days, "gross": round(gross, 2), "tax": round(tax, 2), "fees": round(fees, 2), "net": round(net, 2),
        "model_cost": round(model_cost, 2), "server": round(server, 2), "profit": round(profit, 2),
        "margin": _share(profit, net), "target": target,
        "by_day": {day: {k: round(v, 2) for k, v in entry.items()} for day, entry in by_day.items()},
        "models": sorted(({**m, "cost": round(m["cost"], 2)} for m in models.values()), key=lambda m: -m["cost"]),
        "unpriced": sorted(set(unpriced)), "answers": answers, "cost_per_answer": round(credit, 4), "measured": measured is not None,
        "plan": plan,
        "subscribers": db.session.query(Payment.user_id).filter(Payment.created_at >= now - timedelta(days=33)).distinct().count(),
        "pro_readers": User.query.filter(User.pro_until > now).count(),
        "subscribers_needed": math.ceil(to_cover / each) if each > 0 else None,
        # The least to charge for the target to hold even if a subscriber uses everything.
        "lowest_price": math.ceil(plan["worst_cost"] / room) if room > 0 else None,
        "assumptions": {"credit_usd": ASSUMED_CREDIT_USD, "typical_use": TYPICAL_USE, "enough_answers": ENOUGH_ANSWERS},
    }
