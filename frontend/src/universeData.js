// Stories in which the books look up and think big, and the scholarship worth reading beside them.
// Every line that says what a book records was read on the cited page (numbers follow the PDFs in
// backend/data). `science` is the id of the entry in scienceData.js that sits beside the story.
// Nothing here may say that the ancients already knew modern physics: they were asking, not measuring.

export const UNIVERSE = [
  {
    id: "lila",
    image: "markandeya",
    title: "The queen who found a universe in a room",
    line: "Eight days in one house, a lifetime in another.",
    story: [
      "Queen Lila's husband has died, and she can't accept it. The goddess Saraswati tells her to cover his body with flowers and wait. Then Lila goes looking for him, and finds him: sixteen years old, on a throne, in another life altogether.",
      "It gets stranger. The king was once a poor Brahmin who saw a royal procession go by and wished. That Brahmin has been dead for only eight days. His family is still weeping. The whole kingdom, and all of Lila's marriage, has taken place inside those eight days, inside that small house.",
      "Lila objects, as anyone would: you can't tie up an elephant inside a mustard seed. So the goddess takes her to see. They fly through the three worlds, cross the shell of one cosmos into another, and walk into the Brahmin's front room, where his children are crying.",
    ],
    quote: "That period passed with me as millenniums. Please explain this to me.",
    cite: "Laghu Yoga Vasishtha, Aiyer, pp. 139–151",
    science: "multiverse",
    ask: "In the Yoga Vasishtha, how does Queen Lila find other worlds inside a small house?",
  },
  {
    id: "revati",
    image: "gods-feast",
    title: "The bride who was late by twenty-seven ages",
    line: "A king waits for one song to finish.",
    story: [
      "King Kakudmin has a daughter, Revati, and a list of possible husbands. Being a careful father, he takes both to Brahma's court to ask the creator's advice. The Gandharvas are singing, so he waits politely for the song to end.",
      "Brahma hears the question and laughs. Every man on the list is dead. So are their sons and their grandsons. While the king listened to one song, twenty-seven rounds of the four ages went by on earth.",
      "It ends well. Brahma sends him home with a better name than any on the list: Balarama, Krishna's brother, who has only just been born into the world.",
    ],
    quote: "The men of your choice are dead and gone. I do not hear even of their sons and grandsons.",
    cite: "A Study of the Bhagavata Purana, Sinha, p. 211",
    science: "slow-time",
    ask: "What happened when King Kakudmin took Revati to Brahma's court?",
  },
  {
    id: "every-pore",
    image: "ananta",
    title: "A cosmos in every pore",
    line: "So many universes that Krishna has lost count.",
    story: [
      "The Devi Bhagavata describes a being so large that he is hard to picture and harder to feed. He is the Maha Virat, and he cries with hunger, floating alone, because there is nobody else yet.",
      "In every pore of his skin there is a complete cosmos. Each has its own Brahma, its own Vishnu and its own Shiva, its own heavens and its own underworlds. Narada is told not to ask how many. Krishna himself couldn't count them.",
      "What stays with you is the size of the thought. Your universe is somebody's pore. Your creator has colleagues. And the text says all of it is as brief as bubbles on water.",
    ],
    quote: "In every pore of this Mahâ Virât is existing one Brahmânda (cosmos).",
    cite: "Devi Bhagavata Purana, Vijnanananda, p. 610",
    science: "other-worlds",
    ask: "What does the Devi Bhagavata say about countless universes in the pores of the Maha Virat?",
  },
  {
    id: "trishanku",
    image: "bharadvaja",
    title: "The king who hangs in the sky",
    line: "A stubborn sage, a falling man, and a new set of stars.",
    story: [
      "King Trishanku wants to enter heaven in his own body, without the usual formality of dying. His priests refuse. The sage Vishvamitra, who has a quarrel with those priests, says he will do it himself, and sends the king up.",
      "Indra looks at the uninvited guest and throws him out. Down comes Trishanku, head first, shouting for help. Vishvamitra roars at him to stop where he is. Then, because he is now very angry, he begins making a second heaven in the south, with new stars, and threatens to make a second Indra as well.",
      "The gods come to negotiate. Everyone keeps something. The new stars may stay, beyond the sun's path, and Trishanku shines among them for ever, upside down, neither in heaven nor on earth.",
    ],
    quote: "And 'mid them hung, as one divine, / Head downward shall Trisanku shine.",
    cite: "Valmiki Ramayana, Griffith, pp. 259–260",
    science: null,
    ask: "Why did Vishvamitra create new stars for King Trishanku?",
  },
  {
    id: "first-hymn",
    image: "garuda",
    title: "The hymn that isn't sure",
    line: "Three thousand years old, and still asking.",
    story: [
      "Most creation stories tell you what happened. The hundred and twenty-ninth hymn of the Rig Veda's tenth book asks instead. Before anything was, it says, there wasn't even nothing. No air, no sky beyond it, no death, no sign to divide the days from the nights.",
      "Then it wonders. What covered it all? Where? Was there water, too deep to measure? One Thing breathed without breath, and the first stirring was desire.",
      "The poet doesn't pretend to have been there. It may be the oldest poem to look at the beginning of everything and leave the question open.",
    ],
    quote: "Darkness there was: at first concealed in darkness this All was indiscriminated chaos.",
    cite: "Rig Veda X.129, Griffith, Vol. 2, p. 586",
    science: "first-light",
    ask: "What does the Rig Veda's creation hymn say existed before the world?",
  },
];

export const universeById = (id) => UNIVERSE.find((u) => u.id === id) || null;

// Published by university and scholarly presses, and respected by readers who disagree about much
// else. `about` is our own description. Books that are themselves the subject of a public quarrel are
// left out on purpose.
export const SCHOLARS = [
  {
    id: "goldman", title: "The Rāmāyaṇa of Vālmīki: The Complete English Translation",
    by: "Robert P. Goldman, Sally J. Sutherland Goldman and others", press: "Princeton University Press, 2022",
    url: "https://press.princeton.edu/isbn/9780691225029",
    about: "The whole poem in modern English, in one volume, from the critical edition. If you read one Ramayana after Griffith, read this.",
    ask: "How is Rama described at the very beginning of the Valmiki Ramayana?",
  },
  {
    id: "olivelle", title: "The Early Upaniṣads: Annotated Text and Translation",
    by: "Patrick Olivelle", press: "Oxford University Press, 1998",
    url: "https://sites.utexas.edu/sanskrit/resources/early-upanisads-olivelle-edition/",
    about: "Twelve Upanishads with the Sanskrit facing the English, and notes that say so when a line is uncertain.",
    ask: "What are the main teachings of the early Upanishads?",
  },
  {
    id: "brockington", title: "The Sanskrit Epics",
    by: "John Brockington", press: "Brill, 1998", url: "https://brill.com/view/title/953",
    about: "The scholar's map of both epics: how they grew, their language, and what they tell us about the society that sang them.",
    ask: "What does the Ramayana show us about how people lived?",
  },
  {
    id: "lutgendorf", title: "Hanuman's Tale: The Messages of a Divine Monkey",
    by: "Philip Lutgendorf", press: "Oxford University Press, 2007", url: "https://books.google.com/books?id=fVFC2Nx-LP8C",
    about: "How a messenger in one epic became one of the best-loved gods in the world, told with evident affection.",
    ask: "Who is Hanuman, and why is he so loved?",
  },
  {
    id: "mcdermott", title: "Revelry, Rivalry, and Longing for the Goddesses of Bengal",
    by: "Rachel Fell McDermott", press: "Columbia University Press, 2011", url: "https://doi.org/10.7312/mcde12918",
    about: "The history of Bengal's autumn festivals, Durga, Kali and Jagaddhatri, from landlords' courtyards to city streets.",
    ask: "Why did Rama worship Durga in autumn before fighting Ravana?",
  },
  {
    id: "unesco-durga", title: "Durga Puja in Kolkata",
    by: "UNESCO, Representative List of Intangible Cultural Heritage", press: "Inscribed in 2021",
    url: "https://ich.unesco.org/en/RL/00703",
    about: "The official record of the festival, with photographs and a film, and why the world was asked to help look after it.",
    ask: "How did Durga defeat the buffalo demon?",
  },
];
