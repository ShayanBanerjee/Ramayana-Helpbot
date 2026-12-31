"""Local legends: stories people tell about places, which no indexed book contains.

They live in frontend/src/legends.json, shared with the Local legends room. When a question names one,
the model is given it as a note, clearly apart from the passages, so that it can tell the story without
passing folk memory off as scripture.
"""
import json
import os
import re
from typing import List, Optional

_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "src", "legends.json")

try:
    with open(_PATH, encoding="utf-8") as _f:
        LEGENDS: List[dict] = json.load(_f)
except FileNotFoundError:  # a backend deployed on its own still answers, just without the legends
    LEGENDS = []

_PATTERNS = [(re.compile(legend["match"], re.I), legend) for legend in LEGENDS]


def legend_for(text: str) -> Optional[dict]:
    return next((legend for pattern, legend in _PATTERNS if pattern.search(text or "")), None)


def guidance(legend: dict) -> str:
    story = " ".join(legend["story"])
    return f"""\
A LOCAL LEGEND the reader may be asking about. This is folk tradition kept by Grantha's editors. It is not scripture and
not one of the passages:
<legend title="{legend['title']}">
{story}
Who tells it: {legend['told']}
What the books say: {legend['scripture']['text']}
</legend>
If the question is about this story, tell it, keeping its warmth and humour. Say in your own words that it is what people
tell, then what the books do and do not record. Never set the legend in quotation marks or as a blockquote. If the
question is about something else, ignore this note."""
