// A larger, categorized set of starting questions — the landing screen's
// 4 chips are just a teaser; this is the full library, opened from the
// sidebar. Each entry is a bold "lead" phrase + a muted continuation,
// matching the landing chip style.

export const PROMPT_CATEGORIES = [
  { id: "characters", label: "Characters", image: "coronation" },
  { id: "events", label: "Key Events", image: "ravana-duel" },
  { id: "teachings", label: "Teachings & Dharma", image: "paduka" },
  { id: "questions", label: "Hard Questions", image: "vali" },
  { id: "self", label: "Who Am I?", image: "shankara" },
  { id: "origins", label: "Origins", image: "varaha" },
  { id: "cosmos", label: "Worlds & Cosmology", image: "ananta" },
  { id: "puranas", label: "Related Puranas", image: "gajendra" },
];

export const PROMPT_LIBRARY = [
  // ---------------- Characters ----------------
  {
    id: "char-hanuman",
    category: "characters",
    lead: "Who is Hanuman",
    rest: "and what does his devotion to Rama teach us?",
    prompt: "Who is Hanuman, and what does his devotion to Rama teach us?",
  },
  {
    id: "char-sita",
    category: "characters",
    lead: "Sita's character",
    rest: "— what defines her choices throughout the epic?",
    prompt: "What defines Sita's character and her choices throughout the Ramayana?",
  },
  {
    id: "char-ravana",
    category: "characters",
    lead: "Who is Ravana",
    rest: "and what does his downfall represent?",
    prompt: "Who is Ravana, and what does his downfall represent in the story?",
  },
  {
    id: "char-lakshmana",
    category: "characters",
    lead: "Rama and Lakshmana",
    rest: "— what defines their bond as brothers?",
    prompt: "What is the relationship between Rama and Lakshmana, and what defines their bond?",
  },

  // ---------------- Key Events ----------------
  {
    id: "event-exile",
    category: "events",
    lead: "Rama's exile",
    rest: "— what does it teach about duty over comfort?",
    prompt: "What are the events leading to Rama's exile, and what does it teach about duty over comfort?",
  },
  {
    id: "event-search",
    category: "events",
    lead: "The search for Sita",
    rest: "— how does it unfold across the epic?",
    prompt: "How does the search for Sita unfold in the Kishkindha and Sundara Kandas?",
  },
  {
    id: "event-battle",
    category: "events",
    lead: "The final battle",
    rest: "between Rama and Ravana — how does it unfold?",
    prompt: "What happens during the final battle between Rama and Ravana?",
  },
  {
    id: "event-balakanda",
    category: "events",
    lead: "Summarize the Balakanda",
    rest: "in a few key events",
    prompt: "Summarize the Balakanda in a few key events.",
  },

  // ---------------- Teachings & Dharma ----------------
  {
    id: "teach-dharma",
    category: "teachings",
    lead: "Dharma in the Ramayana",
    rest: "— how is it defined through the story?",
    prompt: "How does the Ramayana define dharma and duty through its story?",
  },
  {
    id: "teach-word",
    category: "teachings",
    lead: "Keeping one's word",
    rest: "— what does the epic teach, even at great cost?",
    prompt: "What does the Ramayana teach about keeping one's word, even at great cost?",
  },
  {
    id: "teach-leadership",
    category: "teachings",
    lead: "Rama as a king",
    rest: "— what does his conduct teach about leadership?",
    prompt: "What lessons on leadership can be drawn from Rama's conduct as a king?",
  },
  {
    id: "teach-loyalty",
    category: "teachings",
    lead: "Loyalty and service",
    rest: "— what does the epic say, through Hanuman and Lakshmana?",
    prompt: "What does the epic say about loyalty and service through the examples of Hanuman and Lakshmana?",
  },

  // ---------------- Hard Questions ----------------
  // Open by design. Each leads with a name the backend router recognises, so it reaches the right guide.
  {
    id: "hard-vali",
    category: "questions",
    lead: "The killing of Vali",
    rest: "— can a just act be done unjustly?",
    prompt: "Why did Rama kill Vali from hiding, and can a just punishment be carried out unjustly?",
  },
  {
    id: "hard-fire",
    category: "questions",
    lead: "The agni pariksha",
    rest: "— what does it look like from Sita's side?",
    prompt: "What was the agni pariksha from Sita's point of view, in her own words?",
  },
  {
    id: "hard-abandon",
    category: "questions",
    lead: "Exiling an innocent queen",
    rest: "— what does a king owe his wife?",
    prompt: "Rama knew Sita was innocent. Was he right to abandon her because of public gossip?",
  },
  {
    id: "hard-cost",
    category: "questions",
    lead: "The cost of being Rama",
    rest: "— what does a god suffer as a man?",
    prompt: "What losses and consequences does Rama suffer as a human being, even as a king and an avatar?",
  },
  {
    id: "hard-freewill",
    category: "questions",
    lead: "Destiny and blame",
    rest: "— if it was fated, is Kaikeyi guilty?",
    prompt: "If Rama's exile was destined to bring about Ravana's death, can Kaikeyi be blamed for it?",
  },
  {
    id: "hard-kumbha",
    category: "questions",
    lead: "Loyalty or conscience",
    rest: "— Kumbhakarna or Vibhishana?",
    prompt: "Who acted more righteously, Kumbhakarna who stayed with Ravana or Vibhishana who left him?",
  },
  {
    id: "hard-dasharatha",
    category: "questions",
    lead: "A ruinous promise",
    rest: "— was Dasharatha right to keep it?",
    prompt: "Was Dasharatha morally right to keep a promise that destroyed his family?",
  },
  {
    id: "hard-lakshmana",
    category: "questions",
    lead: "Rama and Lakshmana's parting",
    rest: "— why must he give up his brother?",
    prompt: "Why does Rama have to give up Lakshmana at the end of the Uttara Kanda, and was it just?",
  },

  // ---------------- Who Am I? ----------------
  {
    id: "self-who",
    category: "self",
    lead: "Who am I?",
    rest: "— what does Advaita Vedanta answer?",
    prompt: "Who am I, according to Advaita Vedanta?",
  },
  {
    id: "self-neti",
    category: "self",
    lead: "Neti, neti",
    rest: "— why describe the Self by what it is not?",
    prompt: "Why do the Upanishads describe the Self as 'neti neti', not this, not this?",
  },
  {
    id: "self-rope",
    category: "self",
    lead: "The rope and the snake",
    rest: "— what kind of illusion is maya?",
    prompt: "How do Shankara and Gaudapada use the rope and the snake to explain maya?",
  },
  {
    id: "self-sleep",
    category: "self",
    lead: "Deep sleep",
    rest: "— where do I go, and who knows I slept?",
    prompt: "What do the Upanishads say happens to the self in deep sleep, and what is turiya?",
  },
  {
    id: "self-thou",
    category: "self",
    lead: "Tat tvam asi",
    rest: "— what does Uddalaka teach his son?",
    prompt: "How does Uddalaka teach Svetaketu 'tat tvam asi' in the Chandogya Upanishad?",
  },
  {
    id: "self-death",
    category: "self",
    lead: "Nachiketa and Death",
    rest: "— what survives?",
    prompt: "What does Death teach Nachiketa about the Self in the Katha Upanishad?",
  },
  {
    id: "self-maitreyi",
    category: "self",
    lead: "Maitreyi's question",
    rest: "— what is wealth to me if I still die?",
    prompt: "What does Yajnavalkya teach Maitreyi about the Self and immortality?",
  },
  {
    id: "self-rama",
    category: "self",
    lead: "Rama's own despair",
    rest: "— what does Vasishtha tell him?",
    prompt: "In the Yoga Vasishtha, what troubles the young Rama about the world, and how does Vasishtha answer?",
  },

  // ---------------- Origins ----------------
  {
    id: "origin-jaya",
    category: "origins",
    lead: "Jaya and Vijaya",
    rest: "— how did heaven's gatekeepers become demons?",
    prompt: "Tell me the story of Jaya and Vijaya, the gatekeepers of Vishnu, and their three births.",
  },
  {
    id: "origin-ravana",
    category: "origins",
    lead: "Ravana's birth",
    rest: "— how does a sage's son become a tyrant?",
    prompt: "How was Ravana born, and how did he win his boon from Brahma?",
  },
  {
    id: "origin-hanuman",
    category: "origins",
    lead: "Hanuman and the sun",
    rest: "— why did he forget his strength?",
    prompt: "Tell me the story of Hanuman's birth, his leap at the sun, and the curse that made him forget his strength.",
  },
  {
    id: "origin-vedavati",
    category: "origins",
    lead: "Vedavati",
    rest: "— was Sita born to destroy Ravana?",
    prompt: "Tell me the story of Vedavati and her connection to Sita's birth.",
  },
  {
    id: "origin-vali",
    category: "origins",
    lead: "Vali and Sugriva",
    rest: "— who was both their father and mother?",
    prompt: "Tell me the story of Riksharaja and the birth of Vali and Sugriva.",
  },
  {
    id: "origin-bhrigu",
    category: "origins",
    lead: "Bhrigu's curse",
    rest: "— why was Vishnu born a man?",
    prompt: "Why did Bhrigu curse Vishnu to be born among mortals and be separated from his wife?",
  },

  // ---------------- Worlds & Cosmology ----------------
  // The Valmiki Ramayana never says "multiverse" — these ask about its own
  // vocabulary (lokas, Svarga, Patala, Brahmaloka) and let the grounded answer
  // say what the text does and does not state.
  {
    id: "cosmos-multiverse",
    category: "cosmos",
    lead: "Many worlds?",
    rest: "— does the Valmiki Ramayana describe more than one world or universe?",
    prompt: "Does the Valmiki Ramayana describe multiple worlds or lokas, and what does it actually say about them?",
  },
  {
    id: "cosmos-trishanku",
    category: "cosmos",
    lead: "Trishanku's heaven",
    rest: "— how did Vishvamitra create a new heaven?",
    prompt: "How did Vishvamitra create a separate heaven for Trishanku, according to the Valmiki Ramayana?",
  },
  {
    id: "cosmos-trivikrama",
    category: "cosmos",
    lead: "Vamana's three steps",
    rest: "— how does Vishnu span the worlds?",
    prompt: "How does the Valmiki Ramayana tell the story of Vishnu as Vamana taking three strides across the worlds?",
  },
  {
    id: "cosmos-ganga",
    category: "cosmos",
    lead: "Ganga's descent",
    rest: "— from heaven to earth and the nether regions",
    prompt: "How does the Ramayana describe the descent of the Ganga from heaven to earth and the nether regions?",
  },
  {
    id: "cosmos-ocean",
    category: "cosmos",
    lead: "Churning of the ocean",
    rest: "— which beings and realms are involved?",
    prompt: "How does the Valmiki Ramayana describe the churning of the ocean, and which beings and realms are involved?",
  },
  {
    id: "cosmos-ravana-worlds",
    category: "cosmos",
    lead: "Ravana and the three worlds",
    rest: "— how far did his power reach?",
    prompt: "How does the Ramayana describe Ravana's power over the three worlds and the gods?",
  },
  {
    id: "cosmos-geography",
    category: "cosmos",
    lead: "The edges of the world",
    rest: "— Sugriva's directions to the search parties",
    prompt: "How does Sugriva describe the regions of the world when he sends the search parties in each direction?",
  },
  {
    id: "cosmos-return",
    category: "cosmos",
    lead: "Rama's return",
    rest: "— what does the Ramayana say about his divine nature at the end?",
    prompt: "What does the Valmiki Ramayana say about Rama's divine nature and his return at the end of the story?",
  },

  // ---------------- Related Puranas ----------------
  {
    id: "purana-avatar",
    category: "puranas",
    lead: "Rama among Vishnu's avatars",
    rest: "— how do the Puranas describe his place?",
    prompt: "How do the Puranas describe Rama's place among Vishnu's avatars?",
  },
  {
    id: "purana-retellings",
    category: "puranas",
    lead: "Other Puranic accounts",
    rest: "— what do they say about the Ramayana's events?",
    prompt: "What do other Puranic texts say about the events of the Ramayana?",
  },
  {
    id: "purana-adhyatma",
    category: "puranas",
    lead: "The Adhyatma Ramayana",
    rest: "— how does its telling differ from Valmiki's?",
    prompt: "How does the Adhyatma Ramayana differ in its telling from Valmiki's Ramayana?",
  },
  {
    id: "purana-dharma-thread",
    category: "puranas",
    lead: "Dharma across the Puranas",
    rest: "— what role does it play connected to Rama's story?",
    prompt: "What role does dharma play across the Puranas connected to Rama's story?",
  },
];

export function promptsFor(categoryId) {
  return PROMPT_LIBRARY.filter((p) => p.category === categoryId);
}
