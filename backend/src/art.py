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
# Shown by the guide to paintings when a question names nobody.
FEATURED = ("golden-deer", "ashoka-grove", "sugriva-challenge", "ravana-duel")

try:
    with open(_PATH, encoding="utf-8") as _f:
        LIBRARY: Dict[str, dict] = json.load(_f)
except FileNotFoundError:  # a backend deployed on its own still answers, just without pictures
    LIBRARY = {}

_IMAGE_RE = re.compile(r"[ \t]*!\[[^\]]*\]\(\s*([^)\s]*)[^)]*\)[ \t]*")


# Words of a question about paintings that say nothing of whom it wants to see.
_IDLE = set("a an and are as at by did do for from given have how in is me of old on or paint painted painter painting picture show "
            "shown some tell that the their them they this to was were what which who with you his her he she it its artist art".split())


def pictures_for(text: str, by_caption: bool = False) -> List[str]:
    """Ids of the pictures that show something the text names, most specific first. `by_caption` also looks in titles and
    descriptions: too loose for an ordinary answer, right for somebody who asks to see paintings of Krishna."""
    words = set(re.findall(r"[a-z]+", (text or "").lower()))
    words |= {w[:-1] for w in words if w.endswith("s")}
    scored = []
    for art_id, art in LIBRARY.items():
        # A key matches when all its words are present; two-word keys are the more telling ones.
        score = sum(len(k.split()) ** 2 for k in art["keys"] if set(k.split()) <= words)
        if by_caption:
            score += len((words - _IDLE) & set(re.findall(r"[a-z]+", f"{art['title']} {art['alt']}".lower())))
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


def reading(offered: List[str]) -> str:
    """For the guide to paintings, whose answer is about the pictures. `look` was written by somebody looking at them."""
    listing = "\n\n".join(
        f"![](art:{i})\nTitle: {p['title']}\nMade by, or where: {p['credit']}\nShows: {p['alt']}" + (f"\nWhere to look: {p['look']}" if p.get("look") else "")
        for i, p in ((i, LIBRARY[i]) for i in offered)
    )
    return f"""\
PAINTINGS on hand, with an editor's notes made in front of each. Where only a place is given, such as Kangra or Basohli, that is
the school it comes from, and the painter's name is not known:

{listing}

Choose two to four that answer the question. Give each its own paragraph or two, and put its code, such as
![](art:{offered[0]}), alone on its own line directly above the paragraph about it. Start with one or two sentences of answer, before
the first picture. Leave out any that don't belong, and never write any other image. The notes are for you: never
mention or quote them, say plainly what is there to be seen, and take what the story says from the context, without
remarking on what the context or an "excerpt" leaves out. Give each painting 70-120 words. If none shows who was asked
for, say so in a sentence and offer the nearest. "## You might also ask" still comes last.
"""


def without_pictures(text: str) -> str:
    return _IMAGE_RE.sub("", text or "")


def keep_valid(answer: str, offered: List[str], limit: int = SHOWN) -> str:
    """Drops every image that was not on offer, repeats, and any beyond the limit."""
    used = []

    def check(match):
        art_id = match.group(1).removeprefix("art:")
        if art_id not in offered or art_id in used or len(used) >= limit:
            return ""
        used.append(art_id)
        return f"\n\n![](art:{art_id})\n\n"

    return re.sub(r"\n{3,}", "\n\n", _IMAGE_RE.sub(check, answer or "")).strip()
