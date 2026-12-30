// Granthalaya — hand-written, not fetched and not generated at runtime.
//
// Every entry in `voices` with a `cite` is quoted from the public-domain book
// it names, and the page is the page of the PDF this app indexes (the same
// numbering the citations under an answer use). Check any addition against
// that PDF; never quote from memory. Where something comes from later or
// popular tradition instead, say so in the text.
//
// Images are public domain, in public/library/ — see `ART` for credits.

const CHITRA = "Balasaheb Pandit Pant Pratinidhi, Chitra Ramayana, 1916";

export const ART = {
  vali: { alt: "Vali lies wounded in the forest as Sugriva stands by", credit: CHITRA },
  agni: { alt: "Sita stands beside the fire while Rama sits with his head in his hand", credit: CHITRA },
  "agni-mewar": { alt: "Mewar manuscript painting of Sita's fire ordeal, gods arriving overhead", credit: "Sahib Din, Mewar, c. 1650" },
  "jaya-vijaya": { alt: "The child-sages confront the gatekeepers of Vaikuntha as Vishnu descends", credit: "Tamil Bhagavata illustration, 1915" },
  varaha: { alt: "Varaha, the boar avatar, fights Hiranyaksha", credit: "Manaku of Guler, c. 1740" },
  shankara: { alt: "Adi Shankara seated with four disciples by a river", credit: "Raja Ravi Varma, 1904" },
  "hanuman-sun": { alt: "The child Hanuman leaps for the red sun", credit: CHITRA },
  ravana: { alt: "Ravana strains beneath Mount Kailasa, Shiva and Parvati above", credit: "Ravi Varma Press, early 20th century" },
  jatayu: { alt: "Ravana cuts Jatayu's wing as Sita turns away", credit: "Raja Ravi Varma, 1906" },
  ashoka: { alt: "Sita sits captive beneath a tree, Hanuman hidden above", credit: CHITRA },
  hermitage: { alt: "Sita, Lava and Kusha in Valmiki's hermitage", credit: "Shangri Ramayana, c. 1675" },
  kaikeyi: { alt: "Dasharatha pleads with Kaikeyi on the floor of her chamber", credit: CHITRA },
  vibhishana: { alt: "Vibhishana arrives in the air above Rama's camp", credit: CHITRA },
  ahalya: { alt: "Ahalya bows before Rama", credit: CHITRA },
  varuna: { alt: "Rama aims his bow at the sea as its lord rises from the waves", credit: CHITRA },
  coronation: { alt: "Rama and Sita enthroned at Ayodhya", credit: CHITRA },
  paduka: { alt: "Bharata kneels to receive Rama's sandals", credit: CHITRA },
};

export const artUrl = (id) => `/library/${id}.jpg`;

const GRIFFITH = "Valmiki Ramayana, Griffith";
const UTTARA = "Uttara Kanda, Dutt";
const SINHA = "Study of the Bhagavata Purana, Sinha";

export const LIBRARY_SECTIONS = [
  {
    id: "questions",
    label: "Great Questions",
    blurb: "Episodes that readers have argued over for two thousand years. The epic lets its characters accuse Rama, so these pages do too.",
  },
  {
    id: "origins",
    label: "Origins",
    blurb: "Before the story, another story: the curses, boons and births that put each character on the road to Lanka.",
  },
];

export const LIBRARY = [
  // ==================== Great Questions ====================
  {
    id: "vali",
    section: "questions",
    image: "vali",
    title: "The arrow from the trees",
    question: "Why did Rama kill Vali from hiding?",
    summary:
      "Two brothers are fighting. A third man, whom one of them has never met, shoots from cover. The dying king asks for an explanation, and the poem gives him an entire canto to do it in.",
    voices: [
      {
        who: "Vali accuses",
        quote: "What fame, from one thou hast not slain / In front of battle, canst thou gain, / Whose secret hand has laid me low / When madly fighting with my foe?",
        cite: `${GRIFFITH}, Book IV, Canto XVII, p. 1242`,
      },
      {
        who: "Rama answers",
        quote: "Thou, Báli, in thy brother's life / Hast robbed him of his wedded wife, / And keepest, scorning ancient right, / His Rumá for thine own delight.",
        cite: `${GRIFFITH}, Book IV, Canto XVIII, p. 1250`,
      },
    ],
    body: [
      "Rama offers not one defence but four. The land belongs to Ikshvaku's line, so he acts for King Bharata as a magistrate, not a duellist. Vali took his living brother's wife, a capital crime. He had sworn friendship to Sugriva and could not break his word. And last, hunters take forest creatures with snares and hidden nets.",
      "The four do not sit easily together. If Vali is a king answerable to law, he is owed a hearing. If he is game, he cannot be guilty. A careful reader may wonder why one good reason needed three more.",
    ],
    openQuestions: [
      { q: "If the punishment was just, does the hidden bow still make it wrong?", agent: "nyaya" },
      { q: "Can Rama be both Vali's judge and Sugriva's sworn ally?", agent: "nyaya" },
      { q: "How do Valmiki, Tulsidas and the Adhyatma Ramayana each explain Vali's death?", agent: "tulana" },
    ],
  },
  {
    id: "god-king",
    section: "questions",
    image: "coronation",
    title: "The price of the crown",
    question: "What can a god-king suffer as a man?",
    summary:
      "Vishnu enters the story as a human being, and the human part is not a costume. He loses his kingdom, his father, his wife twice, and at the end the brother who never left his side.",
    voices: [
      {
        who: "Bhrigu's curse on Vishnu",
        quote: "Thou shalt be born in the region of mortals. And there thou shalt remain separated from thy spouse for many long years.",
        cite: `${UTTARA}, p. 192`,
      },
      {
        who: "Rama, on hearing the city's gossip",
        quote: "I have been pierced to the very vitals by those accusations.",
        cite: `${UTTARA}, Section LV, p. 180`,
      },
    ],
    body: [
      "The Uttara Kanda says the separation was owed. Vishnu had killed the sage Bhrigu's wife for sheltering demons, and Bhrigu cursed him to be born a mortal and live parted from his own wife. Vishnu accepted. Even he does not stand outside consequence.",
      "The last cost is the cruellest. Rama promises Time, who comes disguised as an ascetic, that anyone who interrupts them will die. The sage Durvasa arrives and threatens the whole kingdom, so Lakshmana walks in knowingly. The king who gave up everything for his father's word must now give up his brother for his own.",
    ],
    openQuestions: [
      { q: "Does Rama's suffering answer for what he did to Vali and Sita, or is it unrelated?", agent: "nyaya" },
      { q: "If Rama is Vishnu, is his grief real or a performance?", agent: "tulana" },
      { q: "Why does Rama have to give up Lakshmana at the end?", agent: "katha" },
    ],
  },
  {
    id: "agni-pariksha",
    section: "questions",
    image: "agni",
    title: "Sita and the fire",
    question: "What did Sita say before she entered the fire?",
    summary:
      "She has waited a year in captivity. The war is won. She is brought before her husband in front of two armies, and he tells her to go wherever she likes.",
    voices: [
      {
        who: "Rama",
        quote: "But, lady, 'twas not love for thee / That led mine army o'er the sea.",
        cite: `${GRIFFITH}, Book VI, Canto CXVII, p. 1769`,
      },
      {
        who: "Sita",
        quote: "Why when Hanúmán sent by thee / Sought Lanká's town across the sea, / Couldst thou not give, O lord of men, / Thy sentence of rejection then?",
        cite: `${GRIFFITH}, Book VI, Canto CXVIII, p. 1771`,
      },
      {
        who: "Rama, afterwards",
        quote: "No doubt had I, but surely knew / That Janak's child was pure and true.",
        cite: `${GRIFFITH}, Book VI, Canto CXX, p. 1776`,
      },
    ],
    body: [
      "Read what Sita does. She answers the charge as an argument: do not judge all women by some; what force did to my body, my heart did not do; and if you had already rejected me, why fight the war? Then she, not Rama, orders the pyre. In Valmiki the ordeal is her decision, made because the alternative is to live under the accusation.",
      "Rama then says he never doubted her, and that the test was for the watching crowd. That may be the hardest line in the episode. Later tellings could not leave it alone: in Tulsidas and the Adhyatma Ramayana the woman taken to Lanka is only an illusory Sita, and the fire returns the real one.",
    ],
    openQuestions: [
      { q: "From Sita's point of view, what was the agni pariksha: proof, protest, or despair?", agent: "maithili" },
      { q: "If Rama never doubted Sita, why did he let her walk into the fire?", agent: "maithili" },
      { q: "Why did later Ramayanas invent a shadow Sita?", agent: "tulana" },
    ],
  },
  {
    id: "earth",
    section: "questions",
    image: "hermitage",
    title: "Sita's last refusal",
    question: "Why did Sita return to the earth?",
    summary:
      "Years after the fire, gossip reaches the palace and Rama sends her away, pregnant, without telling her why. When he finally asks her to prove herself again, she answers in a way that ends the asking.",
    voices: [
      {
        who: "Sita's message to Rama",
        quote: "Sita is pure, ever devoted unto thee and engaged in thy well-being. She knows it full well, that afraid of a bad name thou hast renounced her.",
        cite: `${UTTARA}, Section LVIII, p. 186`,
      },
      {
        who: "Rama, before the assembly",
        quote: "Vilification of the people is very powerful.",
        cite: `${UTTARA}, Section CX, p. 288`,
      },
    ],
    body: [
      "Rama admits everything: he knows she is innocent, he knows the twins are his sons, and he sent her away regardless. All he asks is one more public proof. Sita gives it. She calls on the Earth, her mother, to open if she has been true, and the Earth does. She has passed the test and left with her answer.",
      "Rama rages at the ground and threatens to drown it. Nothing comes back. The playwright Bhavabhuti, retelling this in the eighth century, could not bear that ending and wrote a reunion instead.",
      "Griffith's Valmiki stops before this book, and many scholars think the Uttara Kanda is a later addition. The tradition has argued with the story for as long as it has told it.",
    ],
    openQuestions: [
      { q: "Is Sita's return to the earth a defeat, or the one choice nobody could overrule?", agent: "maithili" },
      { q: "Can a ruler owe the public something he does not owe his wife?", agent: "nyaya" },
      { q: "How does Bhavabhuti's Uttara Rama Charita change the ending, and why?", agent: "tulana" },
    ],
  },
  {
    id: "kaikeyi",
    section: "questions",
    image: "kaikeyi",
    title: "Kaikeyi's two boons",
    question: "Is Kaikeyi a villain, or the hinge of the whole story?",
    summary:
      "One night she loves Rama as her own son. By morning she has exiled him. Without her there is no forest, no abduction, no Lanka, and Ravana lives.",
    voices: [],
    body: [
      "Valmiki gives her a persuader, Manthara, and a slow, frightening turn from delight to suspicion. She asks for nothing illegal: the king promised her two boons, and she claims them. The wrong lies in what she asks and what it does to an old man who loves her.",
      "Then the frame widens. If Rama was born to end Ravana, somebody had to send him into the forest. Is a person to blame for an act that the gods required? And if not, was anything in the story freely done?",
    ],
    openQuestions: [
      { q: "If Rama's exile was destined, can Kaikeyi be blamed for it?", agent: "nyaya" },
      { q: "Was Dasharatha right to keep a promise that destroyed his family?", agent: "nyaya" },
      { q: "How do different Ramayanas treat Kaikeyi's guilt?", agent: "tulana" },
    ],
  },
  {
    id: "vibhishana",
    section: "questions",
    image: "vibhishana",
    title: "The brother who left",
    question: "Did Vibhishana follow his conscience or betray his blood?",
    summary:
      "Three brothers see the same wrong. One commits it. One says it is wrong and dies fighting for it anyway. One crosses the sea to the enemy.",
    voices: [
      {
        who: "Rama, when asked to turn him away",
        quote: "Strike not the suppliant when he stands / And asks thee with beseeching hands / For shelter.",
        cite: `${GRIFFITH}, Book VI, p. 1572`,
      },
    ],
    body: [
      "Vibhishana counsels Ravana to return Sita, is humiliated for it, and goes. He also ends the war as king of Lanka, which is why the question never quite closes. Kumbhakarna tells Ravana much the same truth, then picks up his weapon and marches out to die beside him.",
      "Between them the two brothers divide a problem that anyone who has belonged to a family, a company or a country will recognise: when you cannot stop a wrong from inside, do you go down with it, or leave?",
    ],
    openQuestions: [
      { q: "Who was more righteous, Vibhishana or Kumbhakarna?", agent: "nyaya" },
      { q: "Does it matter that Vibhishana gained a throne by changing sides?", agent: "nyaya" },
      { q: "I disagree with my family about something important. What do Vibhishana and Kumbhakarna teach me?", agent: "sarathi" },
    ],
  },
  {
    id: "shambuka",
    section: "questions",
    image: null,
    title: "The ascetic Shambuka",
    question: "How should we read the killing of Shambuka?",
    summary:
      "A Brahmin's child dies. Rama is told the cause is a Shudra performing austerities. He finds the man, asks his birth, and beheads him while the gods applaud.",
    voices: [
      {
        who: "Shambuka",
        quote: "I shall never utter a falsehood since I am willing to conquer the region of gods. I am a Sudra and my name is Sambuka.",
        cite: `${UTTARA}, Section LXXXV, p. 250`,
      },
    ],
    body: [
      "This is the passage admirers of the epic most often skip. It is here because it is in the text. Shambuka is asked one question, answers it honestly, and dies for the answer. No harm by him is shown, only alleged.",
      "Readers have responded in different ways. Some defend the episode by the social order of its imagined age. Many scholars assign the whole Uttara Kanda to a later hand. Anti-caste writers have treated it as the plain meaning of that order. Bhavabhuti, already uneasy, has Rama strike the blow in sorrow and Shambuka rise as a divine being.",
    ],
    openQuestions: [
      { q: "What does the Uttara Kanda actually say about why Shambuka was killed?", agent: "nyaya" },
      { q: "How does Bhavabhuti rewrite the Shambuka episode?", agent: "tulana" },
      { q: "Do the Upanishads support the idea that birth decides who may seek the Self?", agent: "atman" },
    ],
  },
  {
    id: "jatayu",
    section: "questions",
    image: "jatayu",
    title: "The old bird's fight",
    question: "Is it worth fighting when you know you will lose?",
    summary:
      "Jatayu is ancient, alone, and outmatched. He sees Sita carried across the sky and attacks anyway. He fails, and Rama gives him a son's funeral.",
    voices: [],
    body: [
      "Judged by results, Jatayu's fight achieves almost nothing. Sita is still taken. Yet he lives long enough to tell Rama who took her, and the poem honours him as it honours no victor: Rama, who could not perform his own father's rites, performs his.",
      "The Gita puts the principle later and more coolly: you have a claim on the act, not on its fruit. Jatayu is what that sentence looks like with wings.",
    ],
    openQuestions: [
      { q: "What does Jatayu's sacrifice say about acting without hope of success?", agent: "nyaya" },
      { q: "What does the Gita teach about action without attachment to its results?", agent: "atman" },
      { q: "I am exhausted from doing the right thing with no result. What would the texts say?", agent: "sarathi" },
    ],
  },
  {
    id: "ocean",
    section: "questions",
    image: "varuna",
    title: "Rama loses his temper",
    question: "When does patience stop being a virtue?",
    summary:
      "For three nights Rama lies on the grass and politely asks the sea for a way across. The sea ignores him. On the fourth day he reaches for his bow.",
    voices: [
      {
        who: "Rama, to the ocean",
        quote: "Each milder art is tried in vain: / It wins no glory, but disdain.",
        cite: `${GRIFFITH}, Book VI, Canto XXI, p. 1581`,
      },
    ],
    body: [
      "The calmest man in the epic threatens to boil an ocean, and it works: the sea god appears and tells him how to build the bridge. It is a rare glimpse of what Rama's restraint is holding back.",
      "It also spoils a comfortable moral. The story admires gentleness, and then shows gentleness being taken for weakness.",
    ],
    openQuestions: [
      { q: "Was Rama right to threaten the ocean, or was this a failure of self-control?", agent: "nyaya" },
      { q: "What do these texts say about anger, and is it ever righteous?", agent: "nyaya" },
    ],
  },

  // ==================== Origins ====================
  {
    id: "jaya-vijaya",
    section: "origins",
    image: "jaya-vijaya",
    featured: true,
    title: "Jaya and Vijaya at Vishnu's door",
    question: "How did two gatekeepers of heaven become Ravana and Kumbhakarna?",
    summary:
      "The greatest villains in the tradition began as the most trusted servants of God. They lost heaven for doing their job.",
    chapters: [
      {
        title: "The seventh gate",
        text: "Sanaka and his brothers, mind-born sons of Brahma, are ancient sages with the look of children. Eager to see Vishnu, they pass six gates of Vaikuntha unchallenged. At the seventh, two splendid doorkeepers bar the way with their clubs.",
      },
      {
        title: "The curse",
        text: "The sages are stung. In a place where all are one, who is there to keep out? They sentence the pair to be born where passion, anger and greed prevail. The gatekeepers fall at their feet and do not ask for the curse to be lifted.",
      },
      {
        title: "Vishnu takes the blame",
        text: "Vishnu comes to the door himself. He upholds the curse, but he says something remarkable: they are my servants, so I am responsible for what they do. The sages, ashamed, offer to be punished in their place. He tells them it was his own will, spoken through their mouths, and that the two will return to him soon.",
      },
      {
        title: "Three lives as the enemy",
        text: "They are born first as Hiranyaksha and Hiranyakashipu, whom Vishnu meets as the boar Varaha and the man-lion Narasimha. Then as Ravana and Kumbhakarna, whom he meets as Rama. Then as Shishupala and Dantavakra, whom he meets as Krishna. When Shishupala dies, a light leaves his body and enters Krishna. The door opens.",
      },
    ],
    voices: [
      {
        who: "Vishnu to the sages",
        quote: "For they are my servants, and I am indirectly responsible for their deeds.",
        cite: `${SINHA}, p. 61`,
      },
      {
        who: "On Shishupala's death",
        quote: "By this constant though hostile meditation, he attained the state of that he meditated upon.",
        cite: `${SINHA}, p. 361`,
      },
    ],
    body: [
      "In a well-loved popular version the two are offered a choice: seven lives as Vishnu's devotees, or three as his enemies. They choose hatred, because it is the quicker way home. That choice belongs to later retelling rather than to the passages indexed here, but it draws out what the older story implies.",
      "It leaves an unsettling thought behind the whole Ramayana. Ravana never stops thinking about Rama. If attention is a kind of worship, who in the story was the more devoted?",
    ],
    openQuestions: [
      { q: "Tell me the full story of Jaya and Vijaya and their three births", agent: "katha" },
      { q: "If Ravana was Vishnu's gatekeeper under a curse, was he ever free to choose otherwise?", agent: "nyaya" },
      { q: "Can hatred of God lead to liberation, as in the story of Shishupala?", agent: "katha" },
    ],
  },
  {
    id: "ravana",
    section: "origins",
    image: "ravana",
    title: "Ravana, son of a sage",
    question: "How was Ravana born?",
    summary:
      "His father was a seer, his grandfather a mind-born son of Brahma, his half-brother the god of wealth. Ravana's story begins with a mother pointing at that brother.",
    voices: [
      {
        who: "Kaikasi to her son",
        quote: "O son, behold thy brother, Vaicravana, enfolded in effulgence; and, albeit of equal fraternity, behold thee in this plight!",
        cite: `${UTTARA}, p. 45`,
      },
    ],
    body: [
      "The rakshasa Sumali sends his daughter Kaikasi to the sage Vishrava. She arrives at a terrible hour, and he warns her that her sons will be fierce. She pleads; he grants that the last will be righteous. So come Ravana, Kumbhakarna, Shurpanakha, and finally Vibhishana.",
      "What shapes Ravana is not evil blood but comparison. His mother shows him a shining half-brother and asks why he is not the same. He vows to surpass him, and his penances begin.",
    ],
    openQuestions: [
      { q: "Tell me the story of Ravana's birth and his boon", agent: "katha" },
      { q: "Ravana was learned and devout. Why was that not enough?", agent: "nyaya" },
    ],
  },
  {
    id: "hanuman",
    section: "origins",
    image: "hanuman-sun",
    title: "The child who tried to eat the sun",
    question: "Why did Hanuman forget his own strength?",
    summary:
      "Newborn and hungry, he sees the red morning sun, takes it for a fruit, and jumps. He nearly gets there.",
    voices: [
      {
        who: "Agastya to Rama",
        quote: "In the days of yore Hanumán was imprecated by the ascetics... to the effect that he would never be conscious of his whole strength.",
        cite: `${UTTARA}, p. 148`,
      },
    ],
    body: [
      "The sun declines to burn him, because he is a child and has work to do later. Indra is less patient. He strikes him with the thunderbolt, and the boy falls with a broken jaw, the hanu that gives him his name.",
      "His father the Wind picks him up, carries him into a cave, and stops moving. Everything alive begins to suffocate. Only when the gods come to the cave with boons does the world breathe again. Later, tired of his pranks, the ascetics curse the boy to forget what he is. He remembers only when he is needed.",
    ],
    openQuestions: [
      { q: "Tell me the story of Hanuman's birth and childhood", agent: "katha" },
      { q: "What might it mean that Hanuman has to be reminded of his own power?", agent: "atman" },
    ],
  },
  {
    id: "sita",
    section: "origins",
    image: "ashoka",
    title: "The girl in the furrow",
    question: "Where did Sita come from?",
    summary:
      "A king is ploughing a field and turns up a child. The Uttara Kanda says she had been there before, under another name, and had a score to settle.",
    voices: [
      {
        who: "King Janaka",
        quote: "Once, as it chanced, I ploughed the ground, / When sudden, 'neath the share was found / An infant springing from the earth, / Named Sítá from her secret birth.",
        cite: `${GRIFFITH}, Book I, p. 281`,
      },
    ],
    body: [
      "Sita means furrow. She is a daughter of the Earth from her first line, which is why her last one, asking the Earth to take her back, feels less like an ending than a return.",
      "The Uttara Kanda adds a past life. Vedavati, an ascetic who has given herself to Vishnu, is seized by the hair by Ravana. She cuts the hair with her own hand, enters fire, and vows to be reborn for his destruction. Read that way, Sita is not the prize of the war. She is its author.",
    ],
    openQuestions: [
      { q: "Tell me the story of Vedavati and how she is connected to Sita", agent: "katha" },
      { q: "How does the Vedavati story change the way we see Sita's captivity?", agent: "maithili" },
    ],
  },
  {
    id: "vali-sugriva",
    section: "origins",
    image: "vali",
    title: "The monkey and the mirror-lake",
    question: "Who were the parents of Vali and Sugriva?",
    summary:
      "A monkey sees an enemy glaring up from a pool and dives in to attack it. He comes out a woman, and the mother of two kings.",
    voices: [
      {
        who: "Agastya to Rama",
        quote: "Thus Riksharaja was both the father and mother of Vali and Sugriva.",
        cite: `${UTTARA}, p. 155`,
      },
    ],
    body: [
      "Riksharaja, a monkey devoted to Brahma, mistakes his reflection for a rival. The lake changes him. Indra and the Sun both pass by, and each fathers a son: Vali, who receives Indra's golden garland, and Sugriva, child of the Sun. By morning Riksharaja is himself again, and takes his boys home.",
      "Two brothers born of one body who will tear a kingdom apart, and it began with someone attacking his own reflection. The poem does not point this out.",
    ],
    openQuestions: [
      { q: "Tell me the story of Riksharaja and the birth of Vali and Sugriva", agent: "katha" },
      { q: "What caused the quarrel between Vali and Sugriva?", agent: "katha" },
    ],
  },
  {
    id: "valmiki",
    section: "origins",
    image: "hermitage",
    title: "The first poet",
    question: "How did Valmiki become a poet?",
    summary: "The epic begins with a bird shot in the act of love, and a hermit who cannot keep silent about it.",
    voices: [
      {
        who: "Valmiki to the fowler",
        quote: "No fame be thine for endless time, / Because, base outcast, of thy crime.",
        cite: `${GRIFFITH}, Book I, p. 41`,
      },
    ],
    body: [
      "The words come out in metre, and Valmiki is startled by his own voice. Grief, shoka, has become verse, shloka. Brahma appears and tells him to use it for the story of Rama.",
      "The Adhyatma Ramayana tells his earlier life: a man far from holy who repeats Rama's name in one place so long that an anthill, valmika, grows over him. When the sages call him out they say he has been born a second time, and name him for the anthill.",
    ],
    openQuestions: [
      { q: "Tell me the story of Valmiki and the anthill from the Adhyatma Ramayana", agent: "katha" },
      { q: "Why does the Ramayana begin with the killing of a bird?", agent: "tulana" },
    ],
  },
];

export const libraryFor = (sectionId) => LIBRARY.filter((e) => e.section === sectionId);

// One question a day on the landing page, same for everyone, changes at midnight.
export function questionOfTheDay(date = new Date()) {
  const pool = LIBRARY.flatMap((e) => e.openQuestions.map((o) => ({ ...o, entry: e })));
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
  return pool[(day * 7) % pool.length];
}

// ==================== Who am I? ====================
// The five sheaths (pancha kosha) as a guided self-inquiry, outermost first.
export const KOSHAS = [
  {
    id: "anna",
    sanskrit: "अन्नमय कोश",
    name: "Annamaya",
    gloss: "the sheath of food",
    claim: "I am this body.",
    inquiry: "It has been an infant, a child, and what it is now. You were there for all of it. You can feel its aches and see its hands. Is the one who notices the body the same thing as the body?",
  },
  {
    id: "prana",
    sanskrit: "प्राणमय कोश",
    name: "Pranamaya",
    gloss: "the sheath of breath",
    claim: "I am this life-energy.",
    inquiry: "Watch one breath come in and go out. Vigour rises and drains across a single day. Something in you knew you were tired. Was that something tired?",
  },
  {
    id: "mano",
    sanskrit: "मनोमय कोश",
    name: "Manomaya",
    gloss: "the sheath of mind",
    claim: "I am these thoughts and feelings.",
    inquiry: "Wait for the next thought. It arrives, stays a moment and is replaced. If you were the thought, who saw the gap before the next one?",
  },
  {
    id: "vijnana",
    sanskrit: "विज्ञानमय कोश",
    name: "Vijnanamaya",
    gloss: "the sheath of understanding",
    claim: "I am the one who decides and knows.",
    inquiry: "This is the subtlest disguise: the 'I' that takes credit. In deep sleep it vanishes, and yet in the morning you say 'I slept well.' Who was there to know?",
  },
  {
    id: "ananda",
    sanskrit: "आनन्दमय कोश",
    name: "Anandamaya",
    gloss: "the sheath of bliss",
    claim: "I am this peace.",
    inquiry: "Even contentment comes and goes, deep in sleep and faint on waking. Whatever comes and goes is seen. What is it that does not come and go?",
  },
];

export const ATMAN_CORE = {
  sanskrit: "तत् त्वम् असि",
  title: "What is left?",
  text: "Vedanta does not hand you a new object to find. When everything that can be observed has been set aside, the observer has not gone anywhere. The Upanishads call it Atman, and make their boldest claim about it: it is not a private spark inside you but Brahman, the one reality in which everything appears.",
  quote: "It is the True. It is the Self, and thou, Svetaketu, art it.",
  cite: "Chandogya Upanishad, The Upanishads Vol. 1, Müller, p. 217",
};

export const ADVAITA_IDEAS = [
  { term: "Neti, neti", gloss: "not this, not this", text: "The method. The Self is reached by removing what it is not, since it can never be one more thing in front of you.", ask: "What does 'neti neti' mean in the Brihadaranyaka Upanishad?" },
  { term: "Maya", gloss: "appearance", text: "A rope in dim light is taken for a snake. The fear is real, the snake is not, and nothing needs to be killed. Only a lamp is needed.", ask: "Explain maya using the rope and the snake, as Shankara and Gaudapada use it" },
  { term: "Turiya", gloss: "the fourth", text: "Waking, dreaming and deep sleep pass in turn. The Mandukya points to a fourth that is not a state at all: what is present in all three.", ask: "What is turiya in the Mandukya Upanishad, and how does it differ from deep sleep?" },
  { term: "Sakshi", gloss: "the witness", text: "What sees without being touched by what is seen, as a lamp on a stage lights the king and the beggar alike.", ask: "What does the Vivekachudamani teach about the witness?" },
  { term: "Jivanmukti", gloss: "free while living", text: "Liberation is not a place you reach after death. It is the end of a mistake, and it can happen on a Tuesday.", ask: "What is a jivanmukta, according to the Yoga Vasishtha and Vivekachudamani?" },
  { term: "Other voices", gloss: "the disagreement", text: "Ramanuja and Madhva read the same Upanishads and deny that you and God are simply identical. Advaita is one school of Vedanta, not its only voice.", ask: "What objections does Shankara answer from those who say the soul and Brahman are different?" },
];
