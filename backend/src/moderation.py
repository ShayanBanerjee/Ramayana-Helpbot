"""Content moderation gate, run before a message reaches the RAG pipeline.

Uses OpenAI's moderation endpoint (a dedicated, free-to-call classifier —
distinct from the chat model) to catch profanity, hate speech, harassment,
and other harmful content. Deliberately separate from the SMALLTALK/RAMAYANA/
OFF_TOPIC intent classifier in rag.py: that classifier decides *what a
message is about*, this decides *whether it's safe to engage with at all*,
and the two questions shouldn't share a prompt or a failure mode.
"""
import os
import re

from src.prompts import LOCAL_MODERATION_PROMPT

_client_singleton = None


def _client():
    global _client_singleton
    if _client_singleton is None:
        from openai import OpenAI
        _client_singleton = OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))
    return _client_singleton


BLOCKED = "blocked"
DISTRESS = "distress"

# The endpoint scores the *subject* of a sentence, and these epics are about war, curses and a
# woman walking into fire: "Why did Rama kill Vali?" is flagged for violence, "Did Sita try to
# kill herself in the fire?" for self-harm. Alone, those categories say nothing about intent.
# Actual threats and requests for harm also trip hate/harassment/illicit, which still block.
_SUBJECT_MATTER = {"violence", "violence_graphic", "self_harm"}
_DISTRESS = {"self_harm_intent", "self_harm_instructions"}


# Someone writing about their own life in plain words. Checked first and offline, so that a
# moderation outage, or a local-only setup, can never mean they are met with silence.
_FIRST_PERSON_DISTRESS = re.compile(
    r"\b(?:i|i'm|im|i am|i've)\b[^.?!]{0,40}\b(?:kill(?:ing)? myself|end(?:ing)? (?:my life|it all)|take my (?:own )?life|"
    r"want to die|wanna die|better off dead|hurt(?:ing)? myself|suicidal|don'?t want to (?:live|be alive))\b",
    re.IGNORECASE,
)


def _provider() -> str:
    """"openai" or "local". With a local model, messages stay on this machine unless
    MODERATION_PROVIDER=openai says otherwise."""
    from src.llm import settings

    choice = os.getenv("MODERATION_PROVIDER", "auto").strip().lower()
    return choice if choice in ("openai", "local") else ("local" if settings().is_local else "openai")


def _check_locally(text: str, llm=None):
    from src.llm import get_llm

    word = ((llm or get_llm()).invoke(LOCAL_MODERATION_PROMPT.format(text=text)).content or "").strip().upper()
    if word.startswith("DISTRESS"):
        return DISTRESS
    return BLOCKED if word.startswith("ABUSE") else None


def check(text: str, client=None, llm=None):
    """BLOCKED, DISTRESS (someone speaking about harming themselves, who needs care rather than
    a reprimand), or None if the message is fine.

    Fails open (None) on any error: an outage should degrade to "no extra filter", not take
    down chat. The base system prompt's tone and scope rules still apply regardless.
    """
    if not text or not text.strip():
        return None
    if _FIRST_PERSON_DISTRESS.search(text):
        return DISTRESS
    try:
        if client is None and _provider() == "local":
            return _check_locally(text, llm)
        client = client or _client()
        result = client.moderations.create(model="omni-moderation-latest", input=text).results[0]
        if not result.flagged:
            return None
        hits = {name for name, hit in result.categories.model_dump().items() if hit}
    except Exception:
        return None
    # The API returns aliases too ("self-harm/intent"); keep the attribute-style names only.
    hits = {h for h in hits if "/" not in h and "-" not in h}
    if hits & _DISTRESS:
        return DISTRESS
    return BLOCKED if hits - _SUBJECT_MATTER else None
