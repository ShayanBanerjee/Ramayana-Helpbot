"""Bridges the words readers use and the words the indexed books use.

The books are 19th-century translations: Griffith prints "Báli" for Vali, nobody
prints "agni pariksha", and Sinha's gatekeepers are "door-keepers". Verse also
rarely names its speaker, so the most important passage on a subject may contain
none of the words in the question.

Each entry is (pattern, meaning, search terms, landmarks):
- `meaning` is plain English added to the question the cross-encoder scores;
- `search terms` are words from the passages themselves, added to the search only;
- `landmarks` are (file, printed page) pairs checked by hand as THE place in the corpus where this
  is told. They always join the context: Vali's accusation never says "Vali", "Rama" or "hiding",
  so no ranking model can be relied on to find it. Page numbers follow the PDFs in backend/data/;
  re-check them if a PDF is replaced.
"""
import re
from typing import List, Tuple

from src import corpus as c

_TOPICS = [
    (r"\b(?:v[aā]a?li|b[aā]a?li)\b.*(?:kill|slay|slain|hid|death|arrow|shot|just|punish)|"
     r"(?:kill|slay|slain|hid|death|arrow|shot|punish).*\b(?:v[aā]a?li|b[aā]a?li)\b",
     "Vali (Bali), the monkey king, reproaches Rama for shooting him unseen, and Rama's reply",
     "Bali Vali slain secret hand front of battle shaft Sugriva Ruma brother's wife punish sinner",
     [(c.VALMIKI, p) for p in (1242, 1243, 1250, 1251)]),
    # Two Taras: in this library a reader nearly always means Vali's wife, not Brihaspati's.
    (r"^(?!.*(?:br[iv]haspati|chandra|\bmoon\b|\bsoma\b|goddess|budd)).*\bt[aā]r[aā]\b",
     "Tara, wife of the monkey king Vali (Bali) and mother of Angada, counsels Vali and mourns him",
     "Tara Bali Angad queen Vanar Sugriva lament counsel",
     [(c.VALMIKI, p) for p in (1233, 1234, 1235, 1274)]),
    (r"\bgang(?:a|es)\b|bhag[iī]rath",
     "Bhagiratha's penance brings the river Ganga down from heaven, and Shiva catches her in his hair",
     "Ganga Bhagirath Sagar's sons descent Siva head tangles hair", [(c.VALMIKI, p) for p in (199, 200, 201)]),
    (r"golden deer|jewelled deer|\bm[aā]r[iī]cha?\b", "Maricha as the wondrous golden deer; Sita asks for it, Lakshmana suspects",
     "deer Maricha gold Sita Lakshman fiend magic", [(c.VALMIKI, p) for p in (1006, 1008)]),
    (r"r[iī]s[hy]+[ay]*s[hr]+[iy]ng", "Rishyashringa, the hermit boy brought from the forest to end a drought",
     "Rishyasring Vibhandak Lomapad Santa hermit rain", [(c.VALMIKI, p) for p in (68, 73, 77)]),
    (r"v[aā]mana|trivikrama|mah[aā]bali|three (?:steps|strides|paces)|\bbali\b.*\b(?:dwarf|demon|asura|onam)",
     "King Bali of the Daityas gives three steps of land to the dwarf Vamana", "Bali Vamana three steps Sukra Prahlada",
     [(c.BHAGAVATA_STUDY, p) for p in (203, 204, 205)]),
    (r"gajendra|elephant king|\belephant\b.*\bcrocodile\b", "The elephant king, seized by a crocodile, prays to Hari",
     "elephant king crocodile prayed Hari Garuda", [(c.BHAGAVATA_STUDY, 189)]),
    (r"brahm[aā].*\bcalves|\bcalves\b.*(?:brahm|krishna)|brahm[aā] test", "Brahma hides the calves and cowherd boys, and Krishna becomes them all",
     "Brahma calves Gopa boys Krishna", [(c.BHAGAVATA_STUDY, 283)]),
    (r"govardhan", "Krishna lifts Mount Govardhana to shelter the cowherds from Indra's storm",
     "Govardhana Indra rain mountain umbrella cow-pens", [(c.VISHNU_DUTT, p) for p in (419, 420)]),
    (r"muchukunda|k[aā]layavana", "Muchukunda wakes in the cave, burns Kalayavana and praises Krishna",
     "Muchukunda Kalayavana cave asleep", [(c.VISHNU_DUTT, p) for p in (461, 462, 463)]),
    (r"raktab[iī]ja|rakta ?bija", "Raktabija, whose every drop of blood becomes another demon",
     "Rakta-Bija blood drops demons Kali Chamunda", [(c.MARKANDEYA, p) for p in (370, 371)]),
    (r"agni ?par[ie]k?sh?a|agnee|(?:fire|trial).{0,12}ordeal|ordeal.{0,12}fire|(?:trial|test) (?:by|of) fire|"
     r"\bsita\b.*\bfire\b",
     "Sita's words to Rama before she enters the fire to prove her purity",
     "Sita fire pyre flames universal witness Lakshman pile prepare faithful pure spot stain",
     [(c.VALMIKI, p) for p in (1769, 1771, 1772, 1776)]),
    (r"\bsita\b.*(?:abandon|banish|gossip|renounc|earth|exile)|(?:abandon|banish|renounc).*\b(?:sita|innocent queen)\b",
     "Rama renounces Sita because of the people's censure though he knows she is pure",
     "Sita renounced citizens censure calumny bad name Lakshmana hermitage Valmiki pure chaste",
     [(c.UTTARA_KANDA, p) for p in (180, 186, 287, 288)]),
    (r"\bjaya?\b.{0,14}\bvija[iy]a?\b|gate-?keeper|doorkeeper|dw?ar.?p[aā]l",
     "Jaya and Vijaya, the door-keepers of Vishnu, cursed by the Kumaras to be born as Asuras",
     "Jaya Vijaya door-keepers doorkeepers Vaikuntha Kumaras curse Hiranyaksha Hiranyakasipu Ravana Sisupala",
     [(c.BHAGAVATA_STUDY, p) for p in (60, 61, 361)]),
    (r"sh?ambu[ck]a", "Sambuka, the Sudra ascetic slain by Rama", "Sambuka Sudra ascetic penances Brahmana son sword",
     [(c.UTTARA_KANDA, 250), (c.UTTARA_RAMA_CHARITA, 128)]),
    (r"\bwho am i\b|\bwhat am i\b|\btrue self\b|nature of (?:the )?self",
     "What is the Self, the Atman, which is not the body or the mind",
     "Self Atman not the body not the mind witness five sheaths Brahman I am",
     []),
    (r"\bneti\b", "The Self described by 'No, no', not this, not this", "Self described No no incomprehensible",
     []),
    (r"tat ?tvam ?asi|thou art that", "Thou art it: Uddalaka teaches Svetaketu the Self", "Svetaketu thou art it subtile essence True Self",
     [(c.UPANISHADS_1, 217)]),
    (r"turiya", "the fourth state beyond waking, dream and deep sleep", "fourth waking dream sleep Om Self",
     []),
    (r"\bmaya\b|rope.{0,20}snake", "illusion, as a rope is mistaken for a snake", "rope snake illusion Maya ignorance",
     []),
    (r"nachiketa|naciketa", "Death teaches Nachiketas about the Self", "Nakiketas Death Yama Self boon",
     []),
    (r"lakshmana?.*(?:give up|parting|abandon|leave|end)|durvasa",
     "Rama must forsake Lakshmana because of his promise to Kala when Durvasa arrives",
     "Lakshmana Durvasa Kala promise forsake destruction",
     [(c.UTTARA_KANDA, 301), (c.UTTARA_KANDA, 302)]),
    (r"bhrigu", "Bhrigu's curse on Vishnu to be born a mortal and separated from his wife", "Vrigu Bhrigu curse Vishnu wife slain born mortals separated",
     [(c.UTTARA_KANDA, 192)]),
    (r"hanuman.*(?:birth|born|sun|strength|curse|child)", "Hanuman's birth, his leap at the sun and the curse", "Hanuman wind-god son sun fruit Indra thunder-bolt jaw imprecated",
     [(c.UTTARA_KANDA, p) for p in (148, 149, 150)]),
    (r"kumbh?akarna", "", "Kumbhakarna",
     []),
    (r"vedavati|sita.*\b(?:born|birth|origin)", "Vedavati, seized by Ravana, enters fire and is reborn as Sita",
     "Vedavati Ravana hair fire Janaka furrow", [(c.UTTARA_KANDA, p) for p in (69, 70, 71)]),
    (r"riksh?araja|(?:birth|origin|parents|born).*(?:v[aā]li|sugriva)|(?:v[aā]li|sugriva).*(?:birth|origin|parents|born)",
     "Riksharaja, father and mother of Vali and Sugriva", "Riksharaja reflection pond Indra sun",
     [(c.UTTARA_KANDA, p) for p in (153, 154, 155)]),
    (r"ravana.*\b(?:born|birth|origin)|(?:birth|origin) of ravana", "The birth of Ravana to Kaikasi and Visravas",
     "Kaikasi Vicrava Dasagriva born ten necks", [(c.UTTARA_KANDA, p) for p in (43, 44, 45)]),
    (r"(?=.*\b(?:i|my|me)\b)(?=.*\b(?:duty|duties|torn|expectations|career|vocation|should i)\b)",
     "One's own duty, though defective, is better than another's duty well performed",
     "one's own duty another's duty nature action", [(c.GITA, 69), (c.GITA, 61)]),
    (r"(?=.*\b(?:i|my|me)\b)(?=.*\b(?:anxious|anxiety|worried|worry|failure|failing|results?|afraid)\b)",
     "Your business is with action alone, not with its fruit", "action fruit steady mind success ill-success",
     [(c.GITA, 61), (c.GITA, 62)]),
]
_COMPILED = [(re.compile(topic[0], re.IGNORECASE | re.DOTALL), *topic[1:]) for topic in _TOPICS]


def bridge(question: str) -> Tuple[str, str, List[Tuple[str, int]]]:
    """(meaning, search terms, landmarks) for every topic the question touches; empty if none."""
    hits = [topic[1:] for topic in _COMPILED if topic[0].search(question or "")]
    return (
        ". ".join(meaning for meaning, _, _ in hits if meaning),
        " ".join(terms for _, terms, _ in hits),
        [mark for _, _, marks in hits for mark in marks],
    )
