"""Who is asking, and how to speak to them.

The same passage should reach a grieving reader, a child and a sceptic differently. `read()` is a
keyword match, like agents.route(): free, instant and testable. It only changes tone, never the
grounding rules. Order matters: a heavy heart is looked for first, because a joke told to someone in
pain costs far more than a missed joke. When nothing matches, the model is asked to judge for itself.
"""
import re
from typing import NamedTuple



class Listener(NamedTuple):
    id: str
    guidance: str


_HEAVY = Listener("heavy-heart", """\
This reader is carrying something. Listen before you teach, and make NO jokes at all.
- Open with one plain sentence that shows you heard their particular situation, in their own terms. Not "I'm sorry to
  hear that", not a diagnosis, and no silver lining.
- Then offer ONE moment from the passages where somebody stood in a like place, told slowly and exactly. Let it keep
  them company; do not turn it into an instruction or a comparison that makes their pain look small.
- Choose the passage that truly fits. Do not discuss what the passages leave out, or analyse them. Never say suffering is deserved, is karma,
  or is a test.
- End the answer with one gentle, open question they could answer in a sentence, or with leave to just sit with it. If
  they may need more than a book, say in a few words that a person they trust is worth calling today.
- Make the three follow-ups soft, and about them rather than about scholarship.""")

_CHILD = Listener("child", """\
Someone young is listening. Use short sentences and everyday words. Tell it like a bedtime story, with one funny picture
a child would repeat at breakfast, taken from something that happens in the passages. Leave out gore. If something in the
story is unfair, say so. Keep the answer under 180 words, and make the follow-ups things a child would ask.""")

_SCEPTIC = Listener("sceptic", """\
This reader doubts, and that is welcome here: these texts are full of people arguing back. Concede at once what is fair
in the doubt. Use dry, friendly wit if any, aimed at the situation and never at the reader or at believers. Give them the
strongest line in the passages, not a defence of the faith.""")

_SCHOLAR = Listener("scholar", """\
This reader wants precision. Name the book and the section where the passages give it, keep Sanskrit terms with a short
gloss, separate tellings and layers, and say what is uncertain. One dry aside at most.""")

_PLAYFUL = Listener("playful", """\
This reader is in a light mood, so meet them there. Be properly funny: play the scene straight and let its absurdity do
the work, the way an uncle who loves these stories tells them after dinner. Two or three light touches, then one quiet
sentence at the end that turns out to be serious.""")

_OPEN = Listener("open", """\
Read the question for its mood and match it. If it is curious or neutral, allow ONE or two light touches of humour. If it
is about grief, abuse, violence, the fire ordeal, an abandonment or a death, use none.""")

_RULES = (
    (_HEAVY, re.compile(
        r"\b(?:passed away|miscarr\w+|funeral|grie(?:f|ving|ve)|bereave\w*|heart ?broken|lonely|depress\w+|hopeless|"
        r"worthless|divorce\w*|laid off|burn(?:t|ed) out|can'?t (?:cope|go on|sleep|stop crying)|panic attacks?|"
        r"cancer|died|death|dying|lost|losing|failed|failing|failure|afraid|scared|anxious|anxiety|ashamed|guilty|"
        r"alone|tired|torn|betrayed|cheated|abus\w+|hurt|angry|regret|stuck|struggling|crying|broken|exhausted|"
        r"overwhelmed|worried|numb|empty)\b", re.I)),
    (_CHILD, re.compile(
        r"\b(?:for|to|tell) (?:my |a |our |the )?(?:\w+[- ]year[- ]old|kids?|child(?:ren)?|son|daughter|toddler|"
        r"(?:grand|god)(?:son|daughter|child(?:ren)?)|niece|nephew|class)\b|\bbedtime\b|\b(?:i am|i'm) (?:[5-9]|1[0-2])\b|"
        r"\blike i'?m (?:five|5)\b", re.I)),
    (_PLAYFUL, re.compile(
        r"\b(?:funny|joke|funniest|humou?r(?:ous)?|laugh|lol|haha+|hilarious|roast|silly|witty|make me smile)\b|😂|🤣|😄",
        re.I)),
    (_SCEPTIC, re.compile(
        r"\b(?:myth|just a story|made up|fake|nonsense|superstiti\w+|prove|proof|evidence|really happen|believe (?:this|any)|"
        r"ridiculous|atheist|irrational|misogyn\w+|sexist|propaganda|contradict\w*)\b", re.I)),
    (_SCHOLAR, re.compile(
        r"\b(?:sarga|kanda|skandha|adhyaya|verse \d|sutra \d|etymolog\w*|recension|critical edition|philolog\w*|translat\w+|"
        r"interpolat\w*|commentar\w+|bhashya|manuscript|hermeneutic\w*)\b", re.I)),
)
_FIRST_PERSON = re.compile(r"\b(?:i|im|my|me|mine|myself|we|our|us)\b", re.I)
# Heavy whoever says it. The other heavy words are ordinary in an epic about a war and an exile, so
# they count only when the reader is speaking of themselves.
_ALWAYS_HEAVY = re.compile(r"\b(?:miscarr\w+|can'?t (?:cope|go on|stop crying)|panic attacks?)\b", re.I)
# "Tell me", "explain to me", "I want to know": first person, but not about the reader.
_ASIDE = re.compile(
    r"\b(?:tell|teach|show|give|remind|help) me\b|\bexplain (?:it |this )?to me\b|\bmake me\b|"
    r"\bi(?:'d| would)? (?:want|like|love|wish)(?: to (?:know|hear|learn|understand|read))?\b|\bi (?:read|heard|think|wonder)\b",
    re.I)


def read(question: str) -> Listener:
    text = question or ""
    about_me = bool(_FIRST_PERSON.search(_ASIDE.sub(" ", text)))
    for listener, pattern in _RULES:
        if not pattern.search(text):
            continue
        if listener is _HEAVY and not (about_me or _ALWAYS_HEAVY.search(text)):
            continue
        return listener
    return _OPEN

