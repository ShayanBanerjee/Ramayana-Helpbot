"""Drawings an answer may include: a family tree, a timeline, or a route on the map.

The visual guides (`Agent.figure` in src/agents.py) write one as a fenced block of plain lines, which
frontend/src/Figure.jsx draws. The model proposes and code checks, as with pictures in src/art.py: a name
that is not in the passages is dropped, a place that was not offered is dropped, and a drawing left with too
little in it is dropped whole. The reader then simply gets the words.
"""
import re
import unicodedata
from difflib import SequenceMatcher
from typing import Dict, Iterable, List, Tuple

KINDS = ("tree", "timeline", "map")
MOST_ROWS = {"tree": 24, "timeline": 12, "map": 14}
FEWEST_ROWS = {"tree": 3, "timeline": 3, "map": 2}
CLOSE_ENOUGH = 0.8

# The places of frontend/src/sacredGeography.js, in its order (Rama's road first, as he walks it), with other
# names the books use for them. tests/test_figures.py fails if the ids drift apart.
PLACES: Dict[str, Tuple[str, str]] = {
    "ayodhya": ("Ayodhya", "avadh|oudh"),
    "shringverpur": ("Shringverpur", "s[h]?ringa ?ver|zringa ?ver|guha"),
    "prayag": ("Prayag", "bharad[vw]aja|allahabad"),
    "chitrakoot": ("Chitrakoot", "chitraku"),
    "ramtek": ("Ramtek", "ramagiri"),
    "panchavati": ("Panchavati", "janasthan|panchavat"),
    "pampa": ("Pampa", "pampa"),
    "kishkindha": ("Kishkindha", "kis[h]?kind|rishyamuka|rishyamook"),
    "rameswaram": ("Rameswaram", "ramesh?war|bridge"),
    "dhanushkodi": ("Dhanushkodi", "ram(?:a'?s?)? ?(?:setu|bridge)"),
    "lanka": ("Lanka", "lanka|trikuta"),
    "janakpur": ("Janakpur", "mithila|videha"),
    "bithoor": ("Bithoor", "valmiki'?s (?:hermitage|ashram)|tamasa"),
    "lepakshi": ("Lepakshi", ""),
    "bhadrachalam": ("Bhadrachalam", ""),
    "gangasagar": ("Gangasagar", "sagar island|ganga ?sagar"),
    "kalighat": ("Kalighat", ""),
    "tamluk": ("Tamluk", "tamralipta?"),
    "triveni": ("Triveni", ""),
    "phulia": ("Phulia", "krittibas"),
    "nabadwip": ("Nabadwip", "navadvip|chaitanya"),
    "kenduli": ("Kenduli", "jayadeva"),
    "bakreshwar": ("Bakreshwar", "ashtavakra"),
    "tarapith": ("Tarapith", ""),
    "sitakunda": ("Sitakunda", ""),
    "kamakhya": ("Kamakhya", "kamarupa"),
    "kailash": ("Mount Kailash", "kailas"),
    "gangotri": ("Gangotri", ""),
    "kedarnath": ("Kedarnath", "kedara"),
    "badrinath": ("Badrinath", "badari|vadari"),
    "haridwar": ("Haridwar", "hardwar|gangadwara|haridvara"),
    "kurukshetra": ("Kurukshetra", ""),
    "vrindavan": ("Vrindavan", "vrindavana?|gokula?|mathura"),
    "govardhan": ("Govardhan", ""),
    "naimisharanya": ("Naimisharanya", "naimis"),
    "varanasi": ("Varanasi", "benares|kas[h]?i\\b|baranasi"),
    "gaya": ("Gaya", ""),
    "ujjain": ("Ujjain", "avanti|ujjayin"),
    "dwarka": ("Dwarka", "dwar[ai]ka"),
    "somnath": ("Somnath", "prabhasa"),
    "puri": ("Puri", "jagannath"),
    "tirumala": ("Tirumala", "ven[kg]at(?:a|e)"),
    "kanchipuram": ("Kanchipuram", "kanchi"),
}
ROAD = tuple(PLACES)[:11]
# What the books call these places, for the model, which has to match a page to a code.
_KNOWN_AS = {
    "shringverpur": "Guha's town, where the Ganga is crossed",
    "prayag": "Bharadvaja's hermitage, where the Yamuna meets the Ganga",
    "chitrakoot": "Chitrakuta hill, the first cottage; Bharata comes here for the sandals",
    "panchavati": "Janasthan on the Godavari: the leafy hut, Shurpanakha, the golden deer, Sita carried off, Jatayu",
    "pampa": "the lake, after Kabandha; Hanuman is met near it",
    "kishkindha": "Sugriva's and Vali's city, and Rishyamuka hill",
    "rameswaram": "the southern shore, where the bridge begins",
}
_PLACE_RE = {i: re.compile(rf"\b(?:{re.escape(name)}\b{'|' + also if also else ''})", re.I) for i, (name, also) in PLACES.items()}
_WHOLE_ROAD = re.compile(r"\br[aā]ma?\b.*\b(?:route|road|journey|exile|travel|map|walk|path)|(?:route|road|journey|map|places)\b.*\b(?:r[aā]ma?|ramayana|exile)\b", re.I | re.S)

_BLOCK = re.compile(r"\n*^[ \t]*```[ \t]*(tree|timeline|map)\b[^\n]*\n(.*?)(?:^[ \t]*```[ \t]*$|\Z)\n*", re.M | re.S)
_ROW = re.compile(r"^(\s*)[-*•]\s+(.*)$")


def _plain(text: str) -> str:
    """Without accents: Griffith writes Bharadvája, Dutt Bharadwāja."""
    return "".join(ch for ch in unicodedata.normalize("NFKD", text) if not unicodedata.combining(ch))


def places_for(question: str, passages: Iterable[str]) -> List[str]:
    """Ids of the places the question or its passages name, Rama's road first and in order."""
    text = _plain("\n".join([question or "", *passages]))
    whole = _WHOLE_ROAD.search(_plain(question or ""))
    return [i for i in PLACES if (whole and i in ROAD) or _PLACE_RE[i].search(text)]


def _key(word: str) -> str:
    """A name reduced to what its many spellings share: Śūrpaṇakhā, Zúrpanakhá and Shurpanakha come out alike.
    The scanned Griffith also prints "[" for ś and "G" for ṇ in the middle of a word."""
    word = re.sub(r"(?<=\w)\[", "s", word)
    word = re.sub(r"(?<=[a-zà-ÿ])G", "n", word)
    word = re.sub(r"^Z", "S", word)
    word = re.sub(r"[^a-z]", "", _plain(word).lower()).replace("sh", "s").replace("h", "").replace("b", "v").replace("w", "v")
    return re.sub(r"(.)\1+", r"\1", word).rstrip("a")


class Evidence:
    """The names that appear in what the answer was written from."""

    def __init__(self, texts: Iterable[str]):
        self.keys = {k for text in texts for k in map(_key, re.findall(r"[^\W\d_][\w\[]*", text or "")) if k}
        self.seen: Dict[str, bool] = {}

    def has(self, word: str) -> bool:
        key = _key(word)
        if len(key) < 2:
            return True
        if key not in self.seen:
            self.seen[key] = key in self.keys or (len(key) >= 5 and any(
                abs(len(k) - len(key)) <= 2 and k[0] == key[0] and SequenceMatcher(None, key, k).ratio() >= CLOSE_ENOUGH
                for k in self.keys
            ))
        return self.seen[key]

    def supports(self, text: str, starts_a_sentence: bool) -> bool:
        """Whether every name in the text is known. The first word of a sentence is a capital anyway, so it isn't asked about."""
        for sentence in re.split(r"(?<=[.!?:;])\s+", text):
            words = re.findall(r"[^\W\d_][\w'’]*", sentence)
            for n, word in enumerate(words):
                name = re.sub(r"['’]s?$", "", word)
                if word[0].isupper() and len(name) > 2 and not (n == 0 and starts_a_sentence) and not self.has(name):
                    return False
        return True


def _checked(kind: str, body: str, evidence: Evidence, offered: List[str]) -> str:
    title, rows, dropped = "", [], None
    for line in body.splitlines():
        if not rows and line.strip().lower().startswith("title:"):
            title = line.split(":", 1)[1].strip()[:90]
            continue
        row = _ROW.match(line)
        if not row or len(rows) >= MOST_ROWS[kind]:
            continue
        depth = len(row[1].expandtabs(2)) // 2 if kind == "tree" else 0
        label, _, note = (part.strip().strip("*_") for part in row[2].partition("|"))
        if not label:
            continue
        if kind == "tree":
            # Without its parent a child would hang from the wrong branch, so the whole branch goes.
            if dropped is not None and depth > dropped:
                continue
            dropped = None
            if label not in ("…", "...") and not evidence.supports(label, starts_a_sentence=False):
                dropped = depth
                continue
            depth = min(depth, rows[-1][0] + 1) if rows else 0
        elif kind == "map":
            label = label.lower()
            if label not in offered or (rows and rows[-1][1] == label):
                continue
        elif not evidence.supports(f"{label}. {note}", starts_a_sentence=True):
            continue
        if note and not evidence.supports(note, starts_a_sentence=True):
            note = ""
        rows.append((depth, label[:80], note[:220]))
    if len(rows) < FEWEST_ROWS[kind]:
        return ""
    lines = [f"title: {title}"] if title else []
    lines += [f"{'  ' * depth}- {label}{' | ' + note if note else ''}" for depth, label, note in rows]
    return f"\n\n```{kind}\n" + "\n".join(lines) + "\n```\n\n"


def keep_valid(answer: str, kind: str = "", evidence: Iterable[str] = (), offered: Iterable[str] = ()) -> str:
    """The answer with its one drawing checked, and any drawing that was not asked for removed."""
    if "```" not in (answer or ""):
        return answer
    known, places, drawn = Evidence(evidence), list(offered), []

    def check(match):
        block = "" if match[1] != kind or drawn else _checked(kind, match[2], known, places)
        if block:
            drawn.append(kind)
        return block or "\n\n"

    return re.sub(r"\n{3,}", "\n\n", _BLOCK.sub(check, answer)).strip()


def without_figures(text: str) -> str:
    return _BLOCK.sub("\n\n", text or "").strip()


_SHAPES = {
    "tree": """\
```tree
title: (a few words naming the family)
- (oldest name) | (who they are, in at most ten words)
  - (their child) | (whose child by which wife, or what they are known for)
    - (grandchild) | (…)
```
Two more spaces mean one generation down, and nothing else: a name stands under its own father or mother. Before you write each
row, ask whether the row above it is truly that person's parent. Wives, husbands and in-laws are not children: name them in the
note of the one they married ("by Kaikasi, daughter of Sumali") and give them no row. There is one oldest name, and nobody
appears twice. Put in all the brothers and sisters of the last generation. At most 18 names. When a line of kings is long, keep the names that matter to the story
and put "- … | several kings later" where you skip some; do not count the ones you skip.""",
    "timeline": """\
```timeline
title: (a few words naming what is set in order)
- (a short name for the moment) | (what happens and who does it, in at most twenty words)
- (the next moment) | (…)
```
Six to ten rows, earliest first, from the beginning to the very end of what was asked for. Give a day, a season or a number of years only where the books give one.""",
    "map": """\
```map
title: (a few words naming the journey)
- (place code) | (what happens there, in at most twenty words)
- (the next place code) | (…)
```
Use only these place codes, one to a row, in the order they are reached, and only those that belong to your answer. Each note says what happened there at the time, and never
that a book "names" or "recalls" the place. When a whole journey is asked for, start where it starts and give eight to eleven stops,
leaving out no place where the story turns, such as the one where Sita is taken:
{places}""",
}


def guidance(kind: str, offered: List[str]) -> str:
    """What to tell the model, or nothing when there is no drawing to be made."""
    if kind == "map" and len(offered) < FEWEST_ROWS["map"]:
        return ""
    shape = _SHAPES[kind].replace("{places}", "\n".join(f"{i} = {PLACES[i][0]}{f' ({_KNOWN_AS[i]})' if i in _KNOWN_AS else ''}" for i in offered))
    return f"""\
DRAWING. The app turns a block of plain lines into a drawing for the reader. Your answer must hold exactly one, under
"## Answer", straight after your first paragraph, in this form:

{shape}

Every name and event in it must be in the context above: each one is checked by machine, and what is not found there is
removed. Write no Markdown inside the block. Then go on in prose with what a drawing cannot show, 150-260 words, without
repeating it row by row, without mentioning the drawing, and without remarking on what the books, pages or excerpts leave out. "## You might also ask" still comes last.
"""
