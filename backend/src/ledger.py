"""What the language model costs.

Calls run on pool threads with no database session, so they only add to a tally in memory; the request
that started them writes the tally down when its answer is finished.
"""
import threading
from collections import defaultdict

from sqlalchemy.exc import IntegrityError

from src.extensions import db
from src.models import ModelUsage, utcnow

# Dollars per million tokens: (input, cached input, output). Published lists seen in December 2026;
# check them against OpenAI's own page before relying on the finance panel.
PRICES = {
    "gpt-6-luna": (0.10, 0.01, 0.50),
    "gpt-5.6-luna": (0.20, 0.02, 1.20),
    "gpt-6.1-terra": (1.00, 0.05, 5.00),
    "gpt-5.4-nano": (0.20, 0.02, 1.25),
    "gpt-5.4-mini": (0.75, 0.075, 4.50),
}

_lock = threading.Lock()
_tally = defaultdict(lambda: [0, 0, 0, 0])


def record(model: str, usage) -> None:
    usage = usage or {}
    cached = (usage.get("input_token_details") or {}).get("cache_read") or 0
    with _lock:
        row = _tally[(utcnow().strftime("%Y-%m-%d"), model)]
        for i, n in enumerate((1, usage.get("input_tokens", 0), cached, usage.get("output_tokens", 0))):
            row[i] += n


def flush() -> None:
    with _lock:
        waiting = dict(_tally)
        _tally.clear()
    for (day, model), counts in waiting.items():
        change = dict(zip(("calls", "input_tokens", "cached_tokens", "output_tokens"), counts))
        row = ModelUsage.query.filter_by(day=day, model=model)
        for _ in range(2):
            done = row.update({getattr(ModelUsage, k): getattr(ModelUsage, k) + n for k, n in change.items()}, synchronize_session=False)
            if not done:
                db.session.add(ModelUsage(day=day, model=model, **change))
            try:
                db.session.commit()
                break
            except IntegrityError:
                db.session.rollback()


def cost_usd(model: str, input_tokens: int, cached_tokens: int, output_tokens: int):
    """None for a model whose price isn't listed (a local one costs nothing per token)."""
    # Dated snapshots ("gpt-6-luna-2026-10-01") cost what their family does.
    price = PRICES.get(model) or next((p for name, p in PRICES.items() if model.startswith(name + "-20")), None)
    if price is None:
        return None
    return ((input_tokens - cached_tokens) * price[0] + cached_tokens * price[1] + output_tokens * price[2]) / 1e6
