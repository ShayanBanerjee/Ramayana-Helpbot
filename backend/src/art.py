"""Pictures an answer may include.

The library is frontend/src/art.json (one catalogue for both halves of the app; grow it with
scripts/add_art.py). Code decides which pictures are on offer, from the names in the question. The
model only decides whether and where one belongs, by writing ![](art:<id>). Whatever it writes is
checked afterwards, so it can neither invent a picture nor link to one elsewhere.
"""
import json
import os
import re
from typing import Dict, List

_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "src", "art.json")
OFFERED = 4
SHOWN = 2

try:
    with open(_PATH, encoding="utf-8") as _f:
        LIBRARY: Dict[str, dict] = json.load(_f)
except FileNotFoundError:  # a backend deployed on its own still answers, just without pictures
    LIBRARY = {}

_IMAGE_RE = re.compile(r"[ \t]*!\[[^\]]*\]\(\s*([^)\s]*)[^)]*\)[ \t]*")


def pictures_for(text: str) -> List[str]:
    """Ids of the pictures that show something the text names, most specific first."""
    words = set(re.findall(r"[a-z]+", (text or "").lower()))
    words |= {w[:-1] for w in words if w.endswith("s")}
    scored = []
    for art_id, art in LIBRARY.items():
        # A key matches when all its words are present; two-word keys are the more telling ones.
        score = sum(len(k.split()) ** 2 for k in art["keys"] if set(k.split()) <= words)
        if score:
            scored.append((score, art_id))
    scored.sort(key=lambda pair: -pair[0])
    return [art_id for _, art_id in scored[:OFFERED]]


def guidance(offered: List[str]) -> str:
    listing = "\n".join(f"![](art:{i})  shows: {LIBRARY[i]['title']}. {LIBRARY[i]['alt']}." for i in offered)
    return f"""\
PICTURES. The reader sees paintings beside the words. These are on hand:
{listing}
When your answer tells of a person or scene that one of them shows, include it: copy its code, such as
![](art:{offered[0]}), alone on its own line, directly after the paragraph that tells of it. Most answers here should
carry one; use two only if the answer covers two of the scenes. Leave out any that show something you did not tell.
Never open the answer with a picture, never mention or describe it in your sentences, and never write any other image.
"""


def without_pictures(text: str) -> str:
    return _IMAGE_RE.sub("", text or "")


def keep_valid(answer: str, offered: List[str]) -> str:
    """Drops every image that was not on offer, repeats, and any beyond the limit."""
    used = []

    def check(match):
        art_id = match.group(1).removeprefix("art:")
        if art_id not in offered or art_id in used or len(used) >= SHOWN:
            return ""
        used.append(art_id)
        return f"\n\n![](art:{art_id})\n\n"

    return re.sub(r"\n{3,}", "\n\n", _IMAGE_RE.sub(check, answer or "")).strip()
