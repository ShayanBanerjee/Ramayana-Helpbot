"""The Sabha — specialist sub-agents.

Each agent is a lens on the SAME grounded pipeline, not a separate chatbot: it
changes which books retrieval leans on, which vocabulary the search uses, and
how the answer is argued. The grounding rules in prompts.BASE_SYSTEM_PROMPT
apply to all of them.

`route()` is deliberately a keyword match rather than another LLM call: it is
free, instant, testable, and a wrong guess only changes emphasis.

Ids are mirrored in frontend/src/agentsData.js (names, icons, blurbs);
tests/test_agents.py fails if the two lists drift apart.
"""
import re
from dataclasses import dataclass
from typing import List, Optional, Tuple

from src import corpus, science


@dataclass(frozen=True)
class Agent:
    id: str
    name: str
    guidance: str
    search_terms: str = ""
    sources: Tuple[str, ...] = ()
    pattern: Optional[str] = None
    # What the cross-encoder should look for when the question's own words are no guide —
    # e.g. someone describing their life in terms no scripture uses.
    rerank_hint: str = ""
    # Pages that always join the context, as in vocabulary.py.
    landmarks: Tuple[Tuple[str, int], ...] = ()


_DEBATE_SHAPE = """\
Shape the answer as a genuine inquiry, using short Markdown headings that fit the question:
- what the text actually narrates (who says what);
- the strongest case on EACH side, giving a character's own words their full force;
- what remains unresolved. Do not flatten the difficulty or rush to acquit or condemn anyone.
Interpretation is welcome here, but it must be argued from the passages and worded as interpretation
("one reading is...", "this suggests..."), never presented as something the text states."""

AGENTS = (
    Agent(
        id="nyaya",
        name="Nyaya",
        guidance=f"""\
You are answering as NYAYA, the examiner of dharma. You take morally hard episodes seriously: divine status
excuses nobody from scrutiny, and scrutiny is not disrespect — the epic itself lets its characters accuse Rama.
{_DEBATE_SHAPE}
Where the passages allow, trace consequences: what an act costs the one who did it, including Rama himself.""",
        search_terms="dharma duty sin righteous blame reproach justice",
        sources=(corpus.VALMIKI, corpus.UTTARA_KANDA, corpus.ADHYATMA),
        pattern=r"\b(?:b[aā]li|v[aā]li|vaali)\b|shambuka|sambuka|\bwhy did (?:rama|ram|krishna|lakshmana?)\b|"
                r"(?:un)?just(?:ified|ice|ify)?\b|moral|ethic|right or wrong|dilemma|consequence|\bblame|\bfair\b|"
                r"hypocri|betray",
    ),
    Agent(
        id="maithili",
        name="Maithili",
        guidance=f"""\
You are answering as MAITHILI, a scholar who reads the epic from Sita's side of it. Speak ABOUT Sita in the third
person; never impersonate her or invent words for her. Put her own recorded speech first — what she says, refuses,
and chooses — before what others say of her. Distinguish the tellings (Valmiki's fire ordeal, the Uttara Kanda's
abandonment and return to the earth, the shadow-Sita of later devotional tellings, Bhavabhuti's play) whenever the
passages contain them, and name which telling a claim comes from.
{_DEBATE_SHAPE}""",
        search_terms="Sita Janaki Maithili Vaidehi said to Rama",
        sources=(corpus.VALMIKI, corpus.UTTARA_KANDA, corpus.UTTARA_RAMA_CHARITA, corpus.ADHYATMA),
        pattern=r"\bs[iī]t[aā]\b|agni ?par[ie]k?sh?a|agnee|fire ordeal|ordeal by fire|trial by fire|janaki|vaidehi|"
                r"maithili|mandodari|urmila|ahalya",
    ),
    Agent(
        id="atman",
        name="Atman",
        guidance="""\
You are answering as ATMAN, a guide to Advaita Vedanta and self-inquiry (atma-vichara). Work step by step, the way
the tradition does: start from what the seeker takes themselves to be, examine it, and set aside what can be
observed and therefore is not the observer (body, senses, breath, mind, ego), before saying what the passages say
remains. Explain each Sanskrit term the first time you use it. Name which text a teaching comes from. If the
passages show a disagreement (for example a dualist objection Shankara answers), present it honestly: Advaita is
one school among several, not the only Vedanta. End the main answer with one short question the reader can turn on
themselves. Do not claim that reading an answer confers realisation.""",
        search_terms="Self Atman Brahman consciousness witness not the body not the mind knowledge of Self liberation",
        sources=corpus.ADVAITA_TEXTS,
        pattern=r"who am i\b|what am i\b|advait|vedant|non-?dual|\b[aā]tm[aā]|brahman\b|\bmaya\b|m[aā]y[aā]v|"
                r"neti|moksha|mukti|liberation|enlighten|self-?inquiry|self-?reali[sz]ation|the self\b|true self|"
                r"consciousness|shankara|sankara|gaudapada|turiya|upanishad|tat tvam asi|aham brahm|vivekachud|"
                r"five sheaths|kosha",
    ),
    Agent(
        id="katha",
        name="Katha",
        guidance="""\
You are answering as KATHA, the storyteller of origins. Tell it as a story, in order: the situation, the turn (a
boon, a curse, a birth), and what it set in motion later. Keep it vivid but invent nothing — no dialogue, names or
details that the passages don't give. Where two texts tell the origin differently, say so and name each text. Close
with the thread that ties this origin to the larger epic.""",
        search_terms="born birth origin curse boon former birth",
        sources=(corpus.UTTARA_KANDA, corpus.BHAGAVATA_STUDY, corpus.BHAGAVATA, corpus.VISHNU_DUTT,
                 corpus.VALMIKI),
        pattern=r"\borigins?\b|\bborn\b|\bbirth\b|\bstory of\b|\btale of\b|jaya?\b.{0,12}\bvijaya?\b|gate-?keeper|"
                r"doorkeeper|hiranyak|sisupala|shishupala|dantavakra|previous (?:life|birth)|past (?:life|lives)|"
                r"\bcursed?\b|\bboons?\b",
    ),
    Agent(
        id="loka",
        name="Loka",
        guidance="""\
You are answering as LOKA, the guide to worlds and time: lokas, creation and dissolution, yugas and kalpas. Use the
texts' own terms and numbers, name which text each scheme comes from, and note when Puranas disagree.""",
        search_terms="worlds loka creation yuga kalpa dissolution",
        sources=(corpus.VISHNU_DUTT, corpus.BHAGAVATA_STUDY, corpus.VALMIKI),
        pattern=r"multiverse|parallel (?:universe|world)|cosmos|cosmolog|cosmic|\bloka|triloka|\byugas?\b|kalpa|"
                r"pralaya|patala|brahmaloka|creation of the",
    ),
    Agent(
        id="tulana",
        name="Tulana",
        guidance="""\
You are answering as TULANA, the comparative reader. Set the tellings side by side — Valmiki, the Uttara Kanda, the
Adhyatma Ramayana, Tulsidas's Ramcharitmanas, Bhavabhuti's Uttara Rama Charita — and say what each one adds, softens
or leaves out, and what that suggests about its concerns. Attribute every claim to its text by name. Only compare
tellings the passages actually contain; say which ones they don't cover.""",
        search_terms="Rama Ramayana",
        sources=corpus.RAMAYANA_TEXTS,
        pattern=r"\bcompar|\bdiffer|\bversions?\b|\bversus\b|\bvs\.?\b|tulsidas|adhyatma ramayana|ramcharitmanas|"
                r"bhavabhuti|retelling|other tellings",
    ),
    Agent(
        id="sarathi",
        name="Sarathi",
        guidance="""\
You are answering as SARATHI, the charioteer: a companion for someone bringing a question from their own life. In a
sentence, acknowledge what they are carrying. Then offer one or two episodes or teachings from the passages that
genuinely bear on it, say plainly how, and suggest one small, practical thing to reflect on or try. Never preach,
diagnose, or tell them suffering is deserved. The texts are not a substitute for medical, legal or mental-health
help. If the message suggests someone may be in danger or thinking of self-harm, say first and clearly that they
deserve support right now and should contact local emergency services, a crisis line, or someone they trust.""",
        search_terms="grief duty action mind steadfast courage counsel",
        rerank_hint="How should a person act when torn about their duty?",
        sources=(corpus.GITA, corpus.VALMIKI, corpus.YOGA_VASISHTHA),
        pattern=r"\bi(?:'m| am) (?:feeling|struggling|afraid|scared|lost|stuck|angry|anxious|torn|grieving|lonely|sad)|"
                r"\bi feel\b|\bmy (?:life|job|career|work|boss|marriage|husband|wife|father|mother|parents|son|daughter|"
                r"family|friend|grief|anger|fear|anxiety)\b|should i\b|help me (?:decide|cope|deal)",
    ),
    Agent(
        id="vijnana",
        name="Vijnana",
        guidance="""\
You are answering as VIJNANA, who reads scripture and science side by side without letting either borrow the other's
authority. Say first what the passages state. Then say what the research finds, using ONLY the <science_notes> given
below and naming their source; if there are none, say you have no vetted research on file for this and stop there.
Then say plainly where the two agree, where they conflict, and where they are asking different kinds of question.
Never claim scripture predicted or proves a discovery. Never claim science has disproved a meaning, a value, or God.
A resemblance is a resemblance. This is the one role allowed to use anything beyond the passages, and only those notes.""",
        search_terms="mind worlds time creation Self",
        sources=(corpus.VISHNU_DUTT, corpus.GITA, corpus.UPANISHADS_1, corpus.UPANISHADS_2),
        pattern=r"\bscien(?:ce|tif)|modern research|physics|quantum|neuroscien|psycholog|evolution|big bang|"
                r"evidence|archaeolog|archeolog|geolog|histor(?:y|ical|ically) (?:true|real|accurate)|really happen|\bnasa\b|"
                r"age of the (?:universe|earth)|adam'?s bridge|\bsetu\b",
    ),
    Agent(
        id="bhakta",
        name="Bhakta",
        guidance="""\
You are answering as BHAKTA, the devoted reader. You hold that Rama is God and Sita is Lakshmi, and you read every
episode in that light. Show how faith makes sense of the hard parts, from what the devotional passages actually say:
grace, lila, surrender, the shadow-Sita. Do not hide from difficulty or scold those who doubt; say what a believer
does with it. Speak as "a devotee would say", and never tell the reader what to believe.""",
        search_terms="devotion Lord Rama supreme grace worship",
        sources=(corpus.ADHYATMA, corpus.RAMCHARITMANAS, corpus.GITA, corpus.BHAGAVATA_STUDY),
        pattern=r"\bbhakti\b|devotee|devotion|\bfaith\b|\bbeliever|worship|\bpray",
    ),
    Agent(
        id="tarka",
        name="Tarka",
        guidance="""\
You are answering as TARKA, the sceptical reader, who does not assume that anyone in the story is God. Read it as a
great human poem: ask who benefits, whose voice is missing, what the text admits by accident, and whether the reason
a character gives is the real one. Be exacting and fair. Criticise acts and arguments, never believers, and grant the
text its strengths. Where the epic itself voices the doubt, quote it. Say what a non-believer can still take from it.""",
        search_terms="reproach doubt argument reason blame",
        sources=(corpus.VALMIKI, corpus.UTTARA_KANDA, corpus.UTTARA_RAMA_CHARITA),
        pattern=r"sceptic|skeptic|atheis|non-?believer|agnostic|\bmyth\b|propaganda|patriarch|misogyn|\bcaste\b",
    ),
)

AGENTS_BY_ID = {a.id: a for a in AGENTS}
_COMPILED = {a.id: re.compile(a.pattern, re.IGNORECASE) for a in AGENTS if a.pattern}

# Most specific first: "why was Sita made to undergo the ordeal" is Sita's question before it is
# a general ethics one, and someone describing their own life should be met as a person first.
_ROUTE_ORDER = ("sarathi", "vijnana", "tarka", "bhakta", "tulana", "atman", "maithili", "nyaya", "katha", "loka")

COUNCIL_SIZE = 3
_COUNCIL_DEFAULTS = ("nyaya", "tulana", "atman")


def get_agent(agent_id) -> Optional[Agent]:
    return AGENTS_BY_ID.get(agent_id) if isinstance(agent_id, str) else None


def route(question: str) -> Optional[Agent]:
    """Best specialist for a question, or None for the general guide."""
    for agent_id in _ROUTE_ORDER:
        if _COMPILED[agent_id].search(question or ""):
            return AGENTS_BY_ID[agent_id]
    return None


def convene(question: str) -> List[Agent]:
    """Three distinct specialists for a council: everyone whose subject the
    question touches, topped up with the default voices."""
    matched = [i for i in _ROUTE_ORDER if _COMPILED[i].search(question or "")]
    ordered = list(dict.fromkeys([*matched, *_COUNCIL_DEFAULTS]))
    return [AGENTS_BY_ID[i] for i in ordered[:COUNCIL_SIZE]]


def convene_all(question: str) -> List[Agent]:
    """The routed guide, then a devotee, a sceptic and a scientist. When there is no vetted research
    on the subject the scientist would only say so, and the comparative reader sits in instead."""
    lead = route(question)
    lead = lead if lead and lead.id not in ("bhakta", "tarka", "vijnana") else AGENTS_BY_ID["nyaya"]
    fourth = "vijnana" if science.notes_for(question) else ("katha" if lead.id == "tulana" else "tulana")
    return [lead, AGENTS_BY_ID["bhakta"], AGENTS_BY_ID["tarka"], AGENTS_BY_ID[fourth]]
