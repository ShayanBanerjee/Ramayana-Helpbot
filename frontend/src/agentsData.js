// The Sabha — specialist guides. Ids and behaviour live in backend/src/agents.py;
// backend/tests/test_agents.py fails if the two lists of ids drift apart.

export const AGENTS = [
  {
    id: "nyaya",
    name: "Nyaya",
    devanagari: "न्याय",
    role: "Examiner of dharma",
    blurb: "Takes the hard episodes seriously and gives each side its full case, Rama's critics included.",
    sample: "Was Rama right to kill Vali from hiding?",
  },
  {
    id: "maithili",
    name: "Maithili",
    devanagari: "मैथिली",
    role: "Reader for Sita",
    blurb: "Reads the epic from Sita's side, starting with what she herself says and chooses.",
    sample: "What was the agni pariksha from Sita's point of view?",
  },
  {
    id: "atman",
    name: "Atman",
    devanagari: "आत्मन्",
    role: "Guide to Advaita",
    blurb: "Self-inquiry with the Upanishads, Shankara, Gaudapada and the Yoga Vasishtha.",
    sample: "Who am I, if I am not this body or this mind?",
  },
  {
    id: "katha",
    name: "Katha",
    devanagari: "कथा",
    role: "Teller of origins",
    blurb: "The births, boons and curses behind every character, told as stories.",
    sample: "Tell me the story of Jaya and Vijaya at Vishnu's gate",
  },
  {
    id: "tulana",
    name: "Tulana",
    devanagari: "तुलना",
    role: "Comparer of tellings",
    blurb: "Sets Valmiki, Tulsidas, the Adhyatma Ramayana and Bhavabhuti side by side.",
    sample: "How do different Ramayanas explain Sita's fire ordeal?",
  },
  {
    id: "loka",
    name: "Loka",
    devanagari: "लोक",
    role: "Mapper of worlds",
    blurb: "Lokas, yugas, creation and dissolution, in the Puranas' own terms.",
    sample: "How long is a day of Brahma, and what happens when it ends?",
  },
  {
    id: "sarathi",
    name: "Sarathi",
    devanagari: "सारथि",
    role: "Companion for your own life",
    blurb: "Bring something you are carrying. Finds the episode or verse that speaks to it.",
    sample: "I am torn between my duty to my parents and the life I want",
  },
  {
    id: "vijnana",
    name: "Vijnana",
    devanagari: "विज्ञान",
    role: "Scripture beside science",
    blurb: "Sets a passage next to published research, and says where they part.",
    sample: "What do the Upanishads and neuroscience each say about consciousness?",
  },
  {
    id: "bhakta",
    name: "Bhakta",
    devanagari: "भक्त",
    role: "The devoted reader",
    blurb: "How faith reads the hard parts: grace, surrender, and God in human form.",
    sample: "How does a devotee understand Sita's suffering?",
  },
  {
    id: "tarka",
    name: "Tarka",
    devanagari: "तर्क",
    role: "The sceptical reader",
    blurb: "Assumes nobody is divine. Asks who benefits and whose voice is missing.",
    sample: "What would a sceptic say about Rama's reasons for the war?",
  },
];

export const agentById = (id) => AGENTS.find((a) => a.id === id) || null;
