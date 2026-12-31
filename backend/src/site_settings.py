"""Everything a superuser can change from the dashboard while the site is running.

A setting is declared once, here: its type, default and limits. The dashboard draws its controls from
the same list, so adding one needs no new screen. Values live in the app_settings table, are read once
per request, and take effect at once for every worker.
"""
import json
import re
from dataclasses import dataclass
from typing import Any, Optional

from flask import g


@dataclass(frozen=True)
class Setting:
    group: str
    label: str
    default: Any  # its type is the setting's type
    help: str = ""
    low: Optional[float] = None
    high: Optional[float] = None
    choices: Optional[tuple] = None  # ((value, label), ...)
    unit: str = ""
    tier: str = ""  # guest | member | pro: drawn as one row of the table under Tiers, named by `label`


TIERS = ("guest", "member", "pro")
_ADS = ((0, "None"), (1, "Sidebar"), (2, "Sidebar and start page"))
_MODELS = (("quick", "Quick"), ("thoughtful", "Thoughtful"), ("deep", "Deep"))


def _for_each(key: str, label: str, defaults: tuple, help: str = "", **limits) -> dict:
    return {f"{key}_{tier}": Setting("Tiers", label, default, help, tier=tier, **limits) for tier, default in zip(TIERS, defaults)}


SETTINGS = {
    # ---- who may ask, and how much
    "signups_open": Setting("Access", "New accounts", True, "Off: only existing readers can sign in."),
    "guest_limit": Setting("Tiers", "How much they can ask", 5, "Questions for a guest in all, credits a day for a member, credits a month for Pro. A plain answer costs one.", 0, 50, unit="in all", tier="guest"),
    "guest_network_daily": Setting(
        "Access", "Guest questions from one network", 40,
        "Each day. Stops somebody clearing cookies for endless free questions. A school or office shares one network.", 5, 1000),
    "member_daily": Setting("Tiers", "How much they can ask", 20, low=1, high=500, unit="a day", tier="member"),
    "pro_monthly": Setting("Tiers", "How much they can ask", 2000, low=50, high=20000, unit="a month", tier="pro"),
    **_for_each("ads", "Advertisements", (0, 0, 0), "Pro is sold as free of them. If you show some to Pro, the Plans page stops promising that.", choices=_ADS),
    **_for_each("model", "Model that answers", ("quick", "quick", "quick"),
                "A stronger model costs you 3 or 10 times as much an answer, and readers still pay one credit. Pro readers can also choose for themselves.", choices=_MODELS),
    **_for_each("council", "Councils and the full Sabha", (True, True, True), "Several guides at once. For a guest, one counts as a single question."),
    **_for_each("memory", "Follows back", (6, 6, 20), "Earlier messages a follow-up question can reach back to.", low=0, high=40, unit="messages"),
    "maintenance": Setting("Access", "Pause new questions", False, "Reading stays open. Admins can still ask."),
    "admins_suspended": Setting("Access", "Suspend every admin", False, "Takes away all their powers at once, until you turn it off. Superusers keep theirs."),
    # ---- what readers see
    "announcement": Setting("Front page", "Announcement", "", "A line above the page, such as a festival greeting. Empty hides it.", high=200),
    "featured": Setting("Front page", "Featured stories", "", "Story ids that lead the feed. Choose them under Stories.", high=600),
    "sponsor_text": Setting("Sponsor", "What the advertisement says", "", "Shown to the tiers you choose under Tiers. Empty leaves a space marked as reserved.", high=160),
    "sponsor_link": Setting("Sponsor", "Where it leads", "", "A full address beginning https://. Empty shows it without a link.", high=300),
    # ---- how answers are written
    "lenses": Setting("Answers", "Passing thoughts under an answer", True, "One line from a scientist's side and one from today, folded away until opened. Left out for a reader in pain, a child, and when a character speaks."),
    "answer_length": Setting("Answers", "Length of an answer", "normal", "Longer answers cost a little more.",
                             choices=(("short", "Short"), ("normal", "Normal"), ("long", "Long"))),
    "humour": Setting("Answers", "Humour", True, "Never used with a heavy heart, whatever is chosen here."),
    "cache_answers": Setting("Answers", "Reuse answers to our own suggested questions", True, "Free and instant for the second reader on."),
    "address_days": Setting("Privacy", "Keep full network addresses", 30, "Days. After that only the first part is kept, as the privacy page promises. 0 never writes them down.", 0, 30, unit="days"),
    # ---- money. The defaults are assumptions, listed in DEPLOYMENT.md with where each came from.
    "pro_price_inr": Setting("Finance", "Pro price", 299, "A month, tax included. Must equal the amount of the Razorpay plan.", 49, 9999, unit="₹"),
    "margin_target": Setting("Finance", "Profit to aim for", 40, "", 0, 95, unit="%"),
    "usd_inr": Setting("Finance", "Rupees to a dollar", 92.4, "The model is billed in dollars.", 40, 250, unit="₹"),
    "tax_percent": Setting("Finance", "GST inside the price", 18.0, "0 if you are not registered.", 0, 40, unit="%"),
    "gateway_percent": Setting("Finance", "Razorpay's share", 3.6, "Card fee and subscription fee, with GST on both.", 0, 15, unit="%"),
    "server_monthly_inr": Setting("Finance", "Server and domain", 900, "A month. Put your real bill here.", 0, 1000000, unit="₹"),
}


# What these were called when there was one for everybody. Read until the new one is set.
_BEFORE = {"ads_guest": "ad_level", "ads_member": "ad_level", **{f"model_{tier}": "answer_model" for tier in TIERS}}


def tier_of(user) -> str:
    return "guest" if user is None or not user.is_authenticated else "pro" if user.is_pro else "member"


def _stored() -> dict:
    from src.models import AppSetting

    if "site_settings" not in g:
        g.site_settings = {row.key: row.value for row in AppSetting.query.all()}
    return g.site_settings


def get(key: str):
    setting = SETTINGS[key]
    raw = _stored().get(key)
    if raw is None and key in _BEFORE:
        raw = _stored().get(_BEFORE[key])
    if raw is None:
        return setting.default
    try:
        return clean(key, raw if isinstance(setting.default, str) else json.loads(raw))
    except ValueError:  # a limit was tightened since it was saved
        return setting.default


def clean(key: str, value):
    """The value in its proper type, or ValueError with a message fit for the dashboard."""
    setting = SETTINGS.get(key)
    if setting is None:
        raise ValueError(f"There is no setting called {key!r}.")
    kind = type(setting.default)
    if setting.choices:
        if isinstance(value, bool) or value not in [v for v, _ in setting.choices]:
            raise ValueError(f"{setting.label}: not one of the choices.")
        return value
    if kind is str:
        if not isinstance(value, str) or len(value) > setting.high:
            raise ValueError(f"{setting.label}: up to {setting.high} characters.")
        if key == "sponsor_link" and value.strip() and not re.match(r"^https://[^\s/]+\.[^\s]+$", value.strip()):
            raise ValueError(f"{setting.label}: a full address beginning https://")
        return value.strip()
    if kind is bool:
        if not isinstance(value, bool):
            raise ValueError(f"{setting.label}: on or off.")
        return value
    if isinstance(value, bool) or not isinstance(value, (int, float)) or (kind is int and value != int(value)):
        raise ValueError(f"{setting.label}: needs a {'whole ' if kind is int else ''}number.")
    if not setting.low <= value <= setting.high:
        raise ValueError(f"{setting.label}: between {setting.low:g} and {setting.high:g}.")
    return kind(value)


def put(changes: dict) -> dict:
    """Checks every change before saving any. Returns {key: (old, new)} for what really changed."""
    from src.extensions import db
    from src.models import AppSetting

    cleaned = {key: clean(key, value) for key, value in changes.items()}
    changed = {key: (get(key), value) for key, value in cleaned.items() if get(key) != value}
    for key, (_, value) in changed.items():
        db.session.merge(AppSetting(key=key, value=value if isinstance(value, str) else json.dumps(value)))
    db.session.commit()
    g.pop("site_settings", None)
    return changed


def describe() -> list:
    return [{
        "key": key, "group": s.group, "label": s.label, "help": s.help, "type": type(s.default).__name__,
        "value": get(key), "default": s.default, "min": s.low, "max": s.high, "unit": s.unit, "tier": s.tier,
        "choices": [{"value": v, "label": label} for v, label in s.choices] if s.choices else None,
    } for key, s in SETTINGS.items()]
