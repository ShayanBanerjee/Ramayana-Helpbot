"""Ready answers to the questions Grantha itself suggests.

Today's question, the cards and the legends are asked in the same words by many readers. The first
one pays for a model call; the rest get the same answer at once, for nothing. The table lives in the
app's database, so every worker and every server shares it.

Only questions sent with `suggested` are stored, so nothing a reader typed is ever kept here or shown
to somebody else. Anything that could change the answer is part of the key: the guide, the model, the
size of the library, and the text of the prompts themselves.
"""
import hashlib
import json
import os
import re
from datetime import datetime, timedelta, timezone

from flask import current_app
from sqlalchemy.exc import SQLAlchemyError

from src import site_settings
from src.extensions import db
from src.llm import settings
from src.models import CachedAnswer

_SRC = os.path.dirname(os.path.abspath(__file__))
_SHAPES_ANSWERS = ("prompts", "agents", "personas", "listener", "vocabulary", "science", "rag", "art", "legends", "figures")
_SHARED = [os.path.join(_SRC, "..", "..", "frontend", "src", name) for name in ("legends.json", "art.json")]


def _fingerprint() -> str:
    digest = hashlib.sha256()
    for name in _SHAPES_ANSWERS:
        with open(os.path.join(_SRC, f"{name}.py"), "rb") as f:
            digest.update(f.read())
    for path in filter(os.path.exists, _SHARED):
        with open(path, "rb") as f:
            digest.update(f.read())
    return digest.hexdigest()


_CODE = _fingerprint()


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def key_for(question: str, options: dict) -> str:
    index = current_app.extensions.get("hybrid_index")
    words = re.sub(r"\s+", " ", question).strip().rstrip("?.!").lower()
    parts = [words, options, settings().model, getattr(index, "size", 0), _CODE]
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()


def _hours() -> float:
    return current_app.config["ANSWER_CACHE_HOURS"] if site_settings.get("cache_answers") else 0


def get(key: str):
    """(answer, sources, meta), or None."""
    hours = _hours()
    row = db.session.get(CachedAnswer, key) if hours > 0 else None
    if row is None or row.created_at < _now() - timedelta(hours=hours):
        return None
    meta = json.loads(row.meta_json)
    meta.pop("timings", None)
    return row.answer, json.loads(row.sources_json), {**meta, "cached": True, "tokens": dict.fromkeys(meta.get("tokens", {}), 0)}


def put(key: str, answer: str, sources: list, meta: dict) -> None:
    """Never raises: the reader already has their answer."""
    hours = _hours()
    if hours <= 0 or meta.get("intent") != "ramayana":
        return
    try:
        CachedAnswer.query.filter(CachedAnswer.created_at < _now() - timedelta(hours=hours)).delete(synchronize_session=False)
        db.session.merge(CachedAnswer(
            key=key, answer=answer, sources_json=json.dumps(sources), meta_json=json.dumps(meta), created_at=_now(),
        ))
        db.session.commit()
    except SQLAlchemyError:  # two workers finishing the same question together
        db.session.rollback()
