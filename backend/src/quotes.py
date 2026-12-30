"""Checks an answer's quotations against the passages it was given.

A model can misremember a verse beautifully. This is a plain text comparison, so
it cannot be talked into agreeing. Case, punctuation, accents and line breaks are
ignored; a few garbled letters are forgiven, since the books are machine-read scans.
"""
import re
import unicodedata
from difflib import SequenceMatcher
from typing import Dict, Iterable, List

# Curly quotes pair up by shape. Straight ones only count when they open against a word and close
# after one, within a paragraph, so a stray mark can't turn the prose between two quotes into one.
_QUOTED = re.compile(r"“([^“”]{12,600})”|(?<![\w\"])\"(?=[^\s\"])((?:[^\"\n]|\n(?!\s*\n)){12,600})(?<=\S)\"(?!\w)")
# A blockquote runs to the next blank line, even where the model forgot the ">" on later lines.
_BLOCK = re.compile(r"^[ \t]*>.*(?:\n(?![ \t]*(?:\n|$)).*)*", re.MULTILINE)
MIN_WORDS = 5
CLOSE_ENOUGH = 0.88


def _words(text: str) -> List[str]:
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch)).lower()
    return re.findall(r"\w+", text.replace("'", "").replace("’", ""))


def quotations(answer: str) -> List[str]:
    found = []
    for block in _BLOCK.findall(answer or ""):
        lines = [re.sub(r"^[ \t]*>[ \t]?", "", line).strip() for line in block.splitlines()]
        # A blockquote's last line is often its attribution.
        if len(lines) > 1 and re.match(r"[-–—(]", lines[-1].lstrip("*_ ")):
            lines.pop()
        found.append("\n".join(lines).strip("*_ \n\"“”"))
    found += [curly or straight for curly, straight in _QUOTED.findall(_BLOCK.sub("\n", answer or ""))]
    return [q for q in found if len(_words(q)) >= MIN_WORDS]


def _within(wanted: List[str], passage: List[str]) -> bool:
    needle = " ".join(wanted)
    if f" {needle} " in f" {' '.join(passage)} ":
        return True
    n = len(wanted)
    if n < 4:
        return False
    return any(
        word in wanted[:3]
        and SequenceMatcher(None, needle, " ".join(passage[i:i + n]), autojunk=False).ratio() >= CLOSE_ENOUGH
        for i, word in enumerate(passage)
    )


def _found(quote: str, passages: List[List[str]]) -> bool:
    if any(_within(_words(quote), p) for p in passages):
        return True
    # Verse can run over a page break, with a running header in between, and an ellipsis joins
    # separate excerpts. Then every line has to be found, wherever it is.
    parts = [w for w in map(_words, re.split(r"\.{3}|…|\s/\s|\n", quote)) if w]
    return len(parts) > 1 and all(any(_within(w, p) for p in passages) for w in parts)


def verify(answer: str, passages: Iterable[str]) -> Dict:
    """{"checked": n, "missing": [quotations not found in any passage]}"""
    texts = [_words(p) for p in passages]
    quotes = list(dict.fromkeys(quotations(answer)))
    return {
        "checked": len(quotes),
        "missing": [q for q in quotes if not _found(q, texts)],
    }
