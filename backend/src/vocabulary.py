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

_FAMILY = r"famil|lineage|genealog|ancest|descend|dynast|\bvan?m?sha?m?\b|forefather|\bpedigree\b"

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
    # Local legends. The first also covers "akal bodhan", Bengal's name for Rama's autumn worship.
    (r"ak[aā]l ?bodhan|durga ?p(?:u|oo)j[ao]|navar[aā]tr[ai]?|\brama?\b.*\bworship\w*.*\b(?:durga|goddess|devi)\b",
     "Rama keeps the nine-night Navaratra vow in the month of Asvin and the Goddess appears to him before the war",
     "Navaratra vow Asvin Rama Kiskindhya Narada Bhagavati lion worship",
     [(c.DEVI_BHAGAVATA, p) for p in (194, 196, 197)]),
    (r"\bbehula\b|lakh?indar|\bmanas[aā]\b.*(?:goddess|snake|serpent|devi|mangal)|(?:goddess|serpent|snake).*\bmanas[aā]\b",
     "Manasa, the goddess of snakes, her marriage to Jaratkaru and her son Astika",
     "Manasa Jaratkaru Astika snakes Nagas serpent goddess", [(c.DEVI_BHAGAVATA, p) for p in (733, 735, 737)]),
    (r"sh?akti ?(?:peeth|p[iī]th)|k[aā]lighat|k[aā]m[aā]khy[aā]|t[aā]r[aā]p[iī]th|\bsati(?:'s)?\b.*\b(?:body|limbs?|fell|corpse)",
     "Shiva wanders carrying the body of Sati, Vishnu cuts it to pieces, and each place where a part fell is holy",
     "Sati body Vishnu arrows parts fell Sankara Daksa sacred places Kamakhya",
     [(c.DEVI_BHAGAVATA, 527), (c.DEVI_BHAGAVATA, 551)]),
    (r"ganga ?sagar|sagar island|\bkapila?\b.*\b(?:sons|ash|hermitage|sagara?)\b|\bsagara?'?s? (?:sixty|sons)",
     "Kapila burns the sixty thousand sons of Sagara, and the Ganga reaches the sea and frees them",
     "Sagar sons Kapil ashes Bhagirath Ocean shore Ganga dust bedewed", [(c.VALMIKI, p) for p in (193, 194, 204)]),
    (r"gay[aā]s(?:u|oo)ra|\bgaya\b", "The holy demon Gayasura gives his body for a sacrifice, and Gaya becomes holy for the dead",
     "Gayasura demon Gaya stone Vishnu foot ancestors", [(c.AGNI, 469), (c.AGNI, 472)]),
    (r"hari[sś]h?chandra", "King Harishchandra keeps his word to Vishvamitra and serves at the cremation ground",
     "Harishchandra Viswamitra Chandala wife son corpses", [(c.MARKANDEYA, p) for p in (43, 52, 55)]),
    (r"d[wv]?[aā]r[ai]?k[aā]\b.*\b(?:sea|sank|sunk|drown\w*|ocean|flood|submerg\w*)|(?:sea|ocean)\b.*\bd[wv]?[aā]r[ai]?k[aā]\b",
     "Krishna foretells that the ocean will cover Dwaraka once he has left it", "Dwaraka ocean inundate Yadava Daruka",
     [(c.VISHNU_DUTT, 508), (c.VISHNU_DUTT, 510)]),
    (r"\bs[h]?abari\b|\bsavari\b", "Sabari, who waited years for Rama, gives him the fruit she has gathered",
     "Savari Sabari hermitage fruits Guru Rama", [(c.ADHYATMA, 98), (c.ADHYATMA, 99)]),
    # Other worlds and the size of things (universeData.js).
    (r"\blila\b(?!.*krishna)", "Lila and Saraswati cross from one universe into another",
     "Lila Saraswati Jnanakasa Brahmin Padma creation", [(c.YOGA_VASISHTHA, 146), (c.YOGA_VASISHTHA, 151)]),
    (r"multiverse|(?:many|other|parallel|countless|multiple|infinite) (?:universe|cosm)\w*|brahm[aā]ndas?\b|mah[aā] ?vir[aā]t",
     "Countless universes, each with its own Brahma, Vishnu and Shiva, in the pores of the Maha Virat (Devi Bhagavata), and inside the child Rama, where the crow Bhusundi, who tells it to Garuda, spent an age (Ramcharitmanas)",
     "universes atom Brahmanda pore Virat separate Creator Vishnu Siva each world Avadh",
     [(c.DEVI_BHAGAVATA, 610), (c.YOGA_VASISHTHA, 151), (c.RAMCHARITMANAS, 611), (c.RAMCHARITMANAS, 612), (c.DEVI_BHAGAVATA, 96)]),
    (r"(?:another|other|second|met|meet).{0,24}\bbrahm[aā]\b.*(?:shiva|vishnu)|toe-?nail",
     "Brahma, Vishnu and Shiva fly to other worlds, see another Brahma, Vishnu and Shiva, and find the Goddess on Mani Dvipa",
     "car another Brahma Sankara Vishnu bewildered Mani Dvipa nails lotus feet", [(c.DEVI_BHAGAVATA, p) for p in (96, 97, 98, 99)]),
    (r"k[aā]ka? ?bh?ush?und|crow.*\brama\b.*(?:mouth|child|throat|belly|inside)",
     "The crow Bhusundi, who is telling Garuda the story, falls into the child Rama's mouth and sees innumerable universes, each with its own Ayodhya",
     "Bhusundi belly multitudinous universes Avadh hundred years no other Rama", [(c.RAMCHARITMANAS, p) for p in (611, 612, 613)]),
    (r"^(?!.*k[aā]ka)(?=.*bh?ush?und)|(?:earlier|previous|many|eleven) (?:ramas|ramayanas|valmikis)|twelve valmikis",
     "The long-lived crow Bhusunda tells Vasistha what he saw in earlier creations: twelve Valmikis, eleven Ramas",
     "Bhusunda crow Meru creations Vasistha eighth twelve Valmikis eleventh", [(c.YOGA_VASISHTHA, p) for p in (521, 522, 524, 525, 526)]),
    (r"sons of (?:the brahmin )?indu\b|ten (?:sons|brothers|brahmas)", "The ten sons of the Brahmin Indu become ten Brahmas with ten worlds",
     "Indu ten sons Brahma creations sun Akasa", [(c.YOGA_VASISHTHA, p) for p in (190, 191, 192, 193)]),
    (r"\bg[aā]dhi\b(?!.*vish?w?[aā]mitra)", "Gadhi, bathing in a tank, sees himself die, be reborn an outcaste and reign as king of Keera",
     "Gadhi Maya Vishnu tank Keera king elephant Katanja guest", [(c.YOGA_VASISHTHA, p) for p in (401, 402, 403, 406, 407, 408)]),
    # ---- scenes readers ask for most. Prose summaries in the Puranas outrank Griffith's verse, so the scene itself is pinned.
    (r"jat[aā]yu", "The old vulture Jatayu fights Ravana for Sita, wrecks his chariot, and dies in Rama's arms",
     "Jatayus vulture king Ravan combat car wings bleeding", [(c.VALMIKI, p) for p in (1040, 1044, 1045, 1046, 1116, 1117)]),
    (r"\bs[iī]t[aā]\b.*(?:\bin (?:la[nṅ]k[aā]|captiv)|captiv|a[sś]h?oka|prisoner)|a[sś]h?oka (?:grove|v[aā]n)",
     "Hanuman finds Sita weeping under guard in the Asoka grove of Lanka; she turns her back on Ravana and refuses him",
     "Asoka grove Sita fiends watched wept fasting Ravan wooing scorn", [(c.VALMIKI, p) for p in (1447, 1448, 1453, 1455, 1457)]),
    (r"kaikey|manthar", "The maid Manthara works on Queen Kaikeyi, reminds her of Dasharatha's two boons, and Rama's exile is asked for",
     "Kaikeyi Manthara boons Bharat throne banishment", [(c.VALMIKI, p) for p in (353, 357, 358, 359, 385)]),
    (r"sh?[uū]rpa ?-?[nṇ]a[kg]h", "Shurpanakha, Ravana's sister, courts Rama in the forest, is mocked and disfigured, and calls for revenge",
     "giantess Ravan sister Rama wife nose ears Khara", [(c.VALMIKI, p) for p in (901, 903, 904, 905)]),
    (r"(?:burn\w*|fire|flames?|tail).*\bla[nṅ]k[aā]\b|\bla[nṅ]k[aā]\b.*(?:burn|fire|flame)|hanuman.*\btail\b",
     "Ravana has Hanuman's tail set alight; Sita prays the fire will spare him, and he burns Lanka",
     "Vanar tail cotton oil flame burning Lanka Vibhishan envoy", [(c.VALMIKI, p) for p in (1509, 1510, 1511, 1512)]),
    (r"\bg[iī]t[aā]\b.*(?:ang(?:er|ry)|wrath)|(?:ang(?:er|ry)|wrath).*\bg[iī]t[aā]\b",
     "From desire anger is produced, from anger want of discrimination, and then ruin; desire, wrath and avarice are the threefold way to hell",
     "anger wrath desire attachment ravenous foe avarice", [(c.GITA, p) for p in (63, 69, 70, 129)]),
    (r"sthita ?-?pra[jg]|steady[- ]mind|\bg[iī]t[aā]\b.*\b(?:wise|sage)\b", "The person of steady mind, whose heart is not agitated in calamity",
     "steady mind sage calamities pleasures tortoise senses", [(c.GITA, 62), (c.GITA, 63), (c.GITA, 64)]),
    # ---- the Upanishads' conversations
    (r"light of man|(?:sun|moon|fire).*(?:gone|set|out)\b.*\blight\b|\blight\b.*(?:sun|moon).*(?:gone|set|out)\b",
     "Janaka asks Yajnavalkya what is the light of man when sun, moon, fire and sound are gone",
     "Ganaka light of man sun moon fire sound Self", [(c.UPANISHADS_2, p) for p in (220, 221)]),
    (r"two birds", "Two birds on one tree: one eats the sweet fruit, the other looks on", "two birds inseparable friends tree fruit grieving",
     [(c.UPANISHADS_2, 96), (c.UPANISHADS_2, 309)]),
    (r"maitre[yi]+", "Yajnavalkya teaches Maitreyi that everything is dear for the love of the Self", "Maitreyi immortal wealth dear Self",
     [(c.UPANISHADS_2, p) for p in (166, 167, 168)]),
    (r"\bg[aā]rg[iī]\b", "Gargi asks Yajnavalkya in what the worlds are woven, like warp and woof", "Gargi warp woof woven Akshara imperishable",
     [(c.UPANISHADS_2, p) for p in (188, 189, 195, 196)]),
    (r"\bdream(?:s|ing|t)?\b.*(?:wak|awake|real|upanishad|gaudapada)|(?:wak\w*|awake|gaudapada).*\bdream",
     "In dream there are no real chariots, horses or roads, but he creates them; waking compared with dream",
     "dream waking chariots horses roads illusion hungry", [(c.UPANISHADS_2, 222), (c.MANDUKYA, 96), (c.MANDUKYA, 98)]),
    # ---- the Nagas. "Naga sadhu" is a different word: an order of ascetics.
    (r"k[aā]liya\b", "Krishna subdues the serpent Kaliya in the Yamuna; Kaliya says he acted by the nature he was given",
     "Kaliya serpent-king hood Yamuna danced crooked nature punishment", [(c.VISHNU_DUTT, p) for p in (404, 406, 407, 408)]),
    (r"\bkadr[uū]\b|vinat[aā]\b|^(?!.*suras).*mother of (?:the )?(?:nagas|snakes|serpents)|forked tongue",
     "Kadru, mother of snakes, cheats Vinata in the wager on the sun's horse; Garuda frees his mother",
     "Kadru Vinata horse black wager slave Garuda nectar kusa tongues", [(c.DEVI_BHAGAVATA, 89), (c.DEVI_BHAGAVATA, 90)]),
    (r"[aā]st[iī]ka?\b|janamejaya.*(?:snake|serpent|sacrifice)|(?:snake|serpent) sacrifice|sarpa ?(?:satra|yajna)|tak[s]h?aka",
     "Janamejaya's sacrifice of snakes to avenge his father, stopped by the boy Astika",
     "Janamejaya Taksaka Uttanka Sarpa Yajna Astika desist", [(c.DEVI_BHAGAVATA, p) for p in (87, 88, 90)]),
    (r"\bmanas[aā]\b(?! ?(?:sarovar|lake))", "Manasa, goddess of serpents, wife of the sage Jaratkaru and mother of Astika",
     "Manasa Jaratkaru Kasyapa snakes Astika", [(c.DEVI_BHAGAVATA, p) for p in (733, 734, 735)]),
    (r"suras[aā]\b", "Surasa, mother of the Nagas, opens her jaws to stop Hanuman's leap", "Surasa Nagas mother jaws leagues thumb Vanar",
     [(c.VALMIKI, p) for p in (1417, 1418, 1419)]),
    (r"n[aā]ga ?-?p[aā]sh?a?\b|serpent (?:arrow|bond|noose)s?|snake (?:arrow|bond|noose)s?|garuda.*(?:free|rescue|save|heal)\w*.*(?:rama|lakshman)",
     "Indrajit binds Rama and Lakshmana with serpent arrows, and Garuda frees them",
     "Indrajit serpent noose magic bond Garud wing healing", [(c.VALMIKI, p) for p in (1645, 1646, 1660, 1661)]),
    (r"^(?!.*(?:suras|kadr|k[aā]liya|janamejaya|manas[aā]\b|indrajit)).*(?:\bn[aā]gas?\b(?! (?:sadhu|bab|sanyas|sannyas))|p[aā]t[aā]la|serpent (?:people|race|world|realm|kingdom)|snake (?:people|gods)|"
     r"\bshesh?(?:a|nag\w*)\b|\bananta\b)",
     "Patala, the splendid region of the Nagas, praised by Narada; Shesha or Ananta bears the earth on his heads",
     "Patala Nagas Narada jewels Sesha Ananta thousand heads earth", [(c.VISHNU_DUTT, p) for p in (151, 152, 153)]),
    (r"kakudmin?|\brevati\b|\btime\b.{0,24}(?:run|pass|flow|mov|differ|slow|stop)\w*.{0,24}(?:heaven|brahma|worlds?|gods|loka)|(?:heaven|brahma|gods).{0,24}\btime\b.{0,24}(?:run|pass|flow|mov|differ|slow)", "Kakudmin takes his daughter Revati to Brahma's court, and ages pass on earth while he waits",
     "Kakudmin Revati Brahma Gandharvas twenty seven yuga Baladeva", [(c.BHAGAVATA_STUDY, 211)]),
    (r"tri[sś]h?anku|new (?:stars|heaven)", "Vishvamitra raises Trishanku to heaven in his body and creates new stars",
     "Trisanku Visvamitra Indra stars southern sky headlong", [(c.VALMIKI, 259), (c.VALMIKI, 260)]),
    (r"nasadiya|creation hymn|hymn of creation|before (?:the )?(?:creation|world|universe)|\brig ?veda.*\bcreat",
     "Before creation there was neither being nor non-being, and darkness was hidden in darkness",
     "non-existent existent darkness chaos One Thing Desire germ of Spirit", [(c.RIG_VEDA_2, 586)]),
    (r"\b(?:how|who|what|when|where|why)\b.*\b(?:universe|cosmos|world|creation|everything)\b.*\b(?:beg[aiu]n|start|creat|made\b|c[ao]me (?:into|from|about))"
     r"|\b(?:beginning|birth|origins?|creation|creat\w+|made) (?:of )?(?:the |this )?(?:universe|cosmos|world)\b|hiranyagarbha|golden (?:egg|embryo|germ)",
     "The books tell the beginning several ways: a hymn that ends by asking who can know, a golden germ, an egg on the waters like a bubble (Vishnu Purana), and an egg whose halves of silver and gold became earth and sky (Chandogya)",
     "beginning existent egg silver gold Hiranyagarbha waters Prakriti Brahma creation",
     [(c.RIG_VEDA_2, 586), (c.UPANISHADS_1, 169), (c.VISHNU_DUTT, 19), (c.RIG_VEDA_2, 577)]),
    (r"lak(?:sh|s|x)man\w*.{0,20}\b(?:rekha|line|circle)|\brekha\b|(?:magic|protective|drew a|draw a|drawn?) (?:\w+ )?(?:line|circle)\b.*(?:lak(?:sh|s|x)man|s[iī]t[aā]|hut|ravan)",
     "Valmiki's Lakshmana leaves Sita to the gods of the forest and draws no line; in Tulsidas, Mandodari later taunts Ravana that Rama's younger brother drew a little line and even that he could not cross",
     "Lakshman younger brother drew little line could not cross Sita left forest gods guard", [(c.VALMIKI, 1020), (c.RAMCHARITMANAS, 507)]),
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
    (r"\bsita\b.*(?:abandon|banish|gossip|renounc|earth|exile)|(?:abandon|banish|renounc).*\b(?:sita|innocent queen)\b"
     r"|\b(?:right|wrong|unfair|unjust|cruel|treat\w*)\b.*\bsita\b",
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
     [(c.VEDANTA_SUTRAS_1, 385), (c.MANDUKYA, 103), (c.MANDUKYA, 104)]),
    (r"nachiketa|naciketa|\bgood and (?:the )?pleasant", "Death teaches Nachiketas about the Self", "Nakiketas Death Yama Self boon",
     [(c.UPANISHADS_2, p) for p in (63, 64, 65, 66)]),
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
    (r"\bkali\b(?! ?-?(?:yuga?|age))", "The goddess Kali springs from the forehead of Durga",
     "Kali goddess forehead garland of skulls Chanda Munda Chamunda", [(c.DEVI_BHAGAVATA, 352), (c.DEVI_BHAGAVATA, 603)]),
    (r"\bfunn\w+|\bhumou?r\w*|\bjokes?\b|\bcom(?:ic|edy)\b|make me (?:laugh|smile)",
     "The Vanaras get drunk in the honey grove; the giants try to wake Kumbhakarna",
     "Madhuvan honey Dadhimukh Vanars drunk danced Kumbhakarna sleep elephants drums wake",
     [(c.VALMIKI, p) for p in (1519, 1520, 1683, 1684)]),
    (r"\b(?:rama?[- ]?)?set(?:u|hu)\b|\bsetubandh\w*|adam'?s bridge|\bnala\b|bridge.*\b(?:lanka|sea|ocean|rama?|squirrel|monkeys|vanaras?)\b|squirrel",
     "Nala and the Vanaras build the bridge across the sea to Lanka", "Nala bridge ocean Vanars rocks trees hundred leagues",
     [(c.VALMIKI, p) for p in (1586, 1587)]),
    (r"(?=.*\b(?:i|my|our|we)\b)(?=.*\b(?:died|dead|death|passed away|funeral|grief|griev\w*|mourn\w*|bereav\w*)\b)",
     "Rama, told that his father is dead, weeps, and speaks to Bharata about grief and the shortness of life",
     "Rama father dead tears Bharat grief mourn death end of life", [(c.VALMIKI, 772), (c.VALMIKI, 773)]),
    (r"(?=.*\b(?:i|my|me)\b)(?=.*\b(?:duty|duties|torn|expectations|career|vocation|should i|choices?|choose|decide|decision|expect)\b)",
     "The good is one thing, the pleasant another; one's own duty is better than another's; Rama tells his mother why he will go",
     "good pleasant choose one's own duty another's duty nature action Kausalya exile command",
     [(c.GITA, 69), (c.UPANISHADS_2, 66), (c.VALMIKI, 430)]),
    (r"(?=.*\b(?:i|my|me)\b)(?=.*\b(?:anxious|anxiety|worried|worry|failure|failing|results?|afraid)\b)",
     "Your business is with action alone, not with its fruit", "action fruit steady mind success ill-success",
     [(c.GITA, 61), (c.GITA, 62)]),
    # Families, journeys and the whole story in order, for the guides who draw.
    (rf"(?=.*(?:{_FAMILY}))(?=.*(?:\br[aā]m(?:a|'s)?\b|raghu|da[sś]h?arath|ik[sṣ]h?v[aā]ku|ayodhya|solar))",
     "The kings of Ayodhya, as Vasishtha recites them to Janaka before the wedding: from Brahma and Manu to Ikshvaku, first king of "
     "Ayodhya, then Sagara, Bhagiratha, Raghu, Aja, Dasharatha and his four sons",
     "Ikshvaku Manu begot son Raghu Aja Dasaratha pedigree race kings Ayodhya",
     [*((c.VALMIKI, p) for p in (293, 294, 295, 296)), (c.VISHNU_DUTT, 309)]),
    (rf"(?=.*(?:{_FAMILY}))(?=.*(?:\bs[iī]t[aā]\b|janak|mithil|videha))",
     "The kings of Mithila, as Janaka recites them: Nimi, Mithi, the first Janak, down to Hrasvaroma and his two sons, Janaka, "
     "father of Sita, and Kushadhvaja", "Janak pedigree Nimi Mithi Kusadhwaj", [(c.VALMIKI, 296), (c.VALMIKI, 297)]),
    (rf"(?=.*(?:{_FAMILY}|\b(?:sons|children|parents|brothers|siblings|father|mother|grandfather)\b))(?=.*(?:r[aā]va[nṇ]a?|kumbh?akar|vibh[iī][sṣ]h?an|sh?[uū]rpa|kubera))",
     "Ravana's family. Pulastya's son is the sage Vishrava (printed Vicrava). By Bharadvaja's daughter Devavarnini, Vishrava has Kubera, "
     "the lord of riches; by Kaikasi, daughter of the Rakshasa Sumali, he has Ravana (the Ten-necked), Kumbhakarna, Shurpanakha and Vibhishana. "
     "Sumali is no kin of Pulastya: he is Ravana's mother's father",
     "Pulastya Vicrava Kaikasi Sumali daughter Ten-necked Kumbhakarna Bibhishana lord of riches",
     [(c.UTTARA_KANDA, p) for p in (20, 42, 43, 44, 28)]),
    (rf"(?=.*(?:{_FAMILY}|\b(?:sons|children|parents|brothers|siblings|wives)\b))(?=.*(?:krish?[nṇ]a|vasudev|y[aā]dav|balar[aā]m))",
     "Krishna's family: Vasudeva, son of Sura, has Balarama by Rohini and Krishna by Devaki, whose cousin Kansa killed her first six sons",
     "Vasudeva Devaki Rohini Balabhadra sons Kansa Rukmini", [(c.VISHNU_DUTT, 350), (c.VISHNU_DUTT, 354)]),
    (rf"(?=.*(?:{_FAMILY}|\b(?:sons|children|parents|brothers)\b))(?=.*(?:p[aā][nṇ][dḍ]av|p[aā][nṇ][dḍ]u|kaurav|\bkuru|arjun|bh[iī][sṣ]h?ma|dh[rṛ]itar))",
     "The Kuru family: Dhritarashtra, father of Duryodhana and his brothers, and Pandu, whose wives Kunti and Madri bear the five Pandavas, sons of gods",
     "Pandu Kunti Madri Dhritarashtra Yudhishthira Bhima Arjuna Nakula Sahadeva", [(c.VISHNU_DUTT, 366)]),
    (r"^(?!.*\bbharata?\b)(?=.*(?:\br[aā]ma?\b|r[aā]m[aā]yana|\bexile\b))(?=.*(?:\broute\b|\bmap\b|journey|\bplaces\b|\broad\b|travel|geograph))",
     "The road out: Ayodhya, Guha's town on the Ganga (Shringavera), Bharadvaja's hermitage (Prayag), Chitrakuta, Atri, Agastya, "
     "Janasthan on the Godavari (Panchavati), Pampa, Kishkindha, the bridge, Lanka. Flying home, Rama shows Sita the same places in backward order",
     "car Sita behold Lanka bridge Kishkindha Pampa Janasthan Godavari Chitrakuta Bharadvaja Ganga Ayodhya",
     [*((c.VALMIKI, p) for p in (31, 32, 34, 36, 37, 1786, 1787, 1788))]),
    (r"\bbharata?\b(?!v).*(?:journey|route|\bmap\b|find|bring|sets? out|forest)",
     "Bharata goes after Rama with the army: Guha doubts him on the Ganga, Bharadvaja asks why he has come, and at Chitrakuta Rama gives him the sandals",
     "Bharat Guha army Bharadvaja hermitage Chitrakuta sandals Nandigram", [(c.VALMIKI, 711), (c.VALMIKI, 32)]),
    (r"(?=.*(?:r[aā]m[aā]yana|\br[aā]ma?(?:'s)?\b.*\b(?:life|story)|\bexile\b))(?=.*(?:time ?line|chronolog|\border\b|sequence|beginning to end|start to finish))",
     "Narada tells Valmiki the whole story of Rama, in order", "Narad Valmiki story Rama exile Sita Lanka bridge Ravan reign",
     [(c.VALMIKI, p) for p in range(31, 39)]),
    (r"(?=.*(?:\bwar\b|battle|siege))(?=.*(?:lanka|r[aā]va[nṇ]a?|r[aā]m[aā]yana|\br[aā]ma?\b))(?=.*(?:time ?line|chronolog|\border\b|sequence|day by day|step by step|beginning|start to))",
     "The Agni Purana tells the war in order: Angada's embassy, the first battles, the serpent bonds, Kumbhakarna, the healing herbs, Indrajit, "
     "the duel with Ravana, Sita's fire and the return", "Angada Kumbhakarna Indrajit Matali Ravana Vanaras Rakshasas slain",
     [(c.AGNI, p) for p in (71, 72, 73, 74)]),
]
# Books by the names readers give them. A question that names one should be answered from it.
_BOOKS = [(re.compile(pattern, re.IGNORECASE), files) for pattern, files in (
    (r"\bg[iī]t[aā]\b", (c.GITA,)),
    (r"upanis[hṣ]\w*", (c.UPANISHADS_1, c.UPANISHADS_2)),
    (r"m[aā][nṇ][dḍ][uū]kya|gaudapada", (c.MANDUKYA,)),
    (r"rig ?-?veda", ("rigveda_griffith_vol1.pdf", c.RIG_VEDA_2)),
    (r"vivekachudamani", (c.VIVEKACHUDAMANI,)),
    (r"(?:vedanta|brahma) sutras?", (c.VEDANTA_SUTRAS_1, c.VEDANTA_SUTRAS_2)),
    (r"yoga ?-?vas[ih]+[sṣ][ht]+h?a", (c.YOGA_VASISHTHA,)),
    (r"ramcharitm[aā]nas|\bmanas\b|tulsi ?das", (c.RAMCHARITMANAS,)),
    (r"adhy[aā]tma", (c.ADHYATMA,)),
    (r"uttara ?k[aā]nda", (c.UTTARA_KANDA,)),
    (r"valmiki", (c.VALMIKI, c.UTTARA_KANDA)),
    (r"dev[iī] ?bh[aā]gavata", (c.DEVI_BHAGAVATA,)),
    (r"(?<!devi )(?<!devī )bh[aā]gavata(?!m? ?g[iī]t)", (c.BHAGAVATA, c.BHAGAVATA_STUDY)),
    (r"vish?[nṇ]u ?pur", (c.VISHNU_DUTT,)),
    (r"m[aā]rkandeya ?pur", (c.MARKANDEYA,)),
    (r"agni ?pur", (c.AGNI,)),
    (r"garuda ?pur", ("garuda_puranam_dutt.pdf",)),
    (r"padma ?pur", ("padma_purana.pdf",)),
    (r"sh?iva ?pur", ("shiva_purana_shastri_part1.pdf",)),
)]
# "What does the Gita say about anger?" is, for the cross-encoder, a question about anger. With the
# title left in, prefaces and tables of contents win, because they are what names the book.
_SAYS = re.compile(r"^.*?\b(?:say|says|said|teach|teaches|tell us|describe|describes|mention|mentions)\b(?: to us)?\s*(?:about|of|on)?\s*", re.IGNORECASE)
_EPIC = re.compile(
    r"\br[aā]m(?:a|ayana)?\b|\bs[iī]t[aā]\b|lak[sṣ]h?ma[nṇ]a?\b|bharata\b|hanuman|r[aā]va[nṇ]|\bla[nṅ]k[aā]\b|jat[aā]yu|kaikey|"
    r"kau[sś]h?aly|da[sś]h?arath|sugr[iī]v|\bv[aā]a?li\b|vibh[iī][sṣ]h?an|kumbh?akar|indrajit|meghn[aā]d|sh?[uū]rpa|mandodari|"
    r"ayodhya|vanaras?\b|m[aā]r[iī]ch|sh?abar[iī]|jambav|angad|ahaly|manthar", re.IGNORECASE)


def books_for(question: str) -> Tuple[Tuple[str, ...], str]:
    """(books to lean on, what the cross-encoder should be asked). Both empty when the question gives no hint."""
    named = tuple(dict.fromkeys(f for pattern, files in _BOOKS if pattern.search(question or "") for f in files))
    if named:
        topic = _SAYS.sub("", question).strip(" ?.")
        return named, topic if len(topic) > 3 and topic != question.strip(" ?.") else ""
    return (c.RAMAYANA_TEXTS if _EPIC.search(question or "") else ()), ""


_COMPILED = [(re.compile(topic[0], re.IGNORECASE | re.DOTALL), *topic[1:]) for topic in _TOPICS]


def bridge(question: str) -> Tuple[str, str, List[Tuple[str, int]]]:
    """(meaning, search terms, landmarks) for every topic the question touches; empty if none."""
    hits = [topic[1:] for topic in _COMPILED if topic[0].search(question or "")]
    return (
        ". ".join(meaning for meaning, _, _ in hits if meaning),
        " ".join(terms for _, terms, _ in hits),
        [mark for _, _, marks in hits for mark in marks],
    )
