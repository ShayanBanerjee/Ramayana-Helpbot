// The quiet corner: questions worth an evening, each answered from a page that was read first.
// `answer` retells what the cited pages say (numbers follow the PDFs in backend/data); `sit` is ours, a
// thought to carry away. As in universeData.js, nothing may say that the books foresaw modern physics.
// Give every new `ask` its pages in backend/src/vocabulary.py; tests on both sides check the pairing.

export const QUIET_GROUPS = [
  { id: "self", label: "Who is asking?", lede: "Four conversations from the Upanishads. The teachers in them rarely hand over an answer. They take away the wrong ones." },
  { id: "dream", label: "Dream and waking", lede: "You were certain in last night's dream too. These books noticed, and would not let it go." },
  { id: "worlds", label: "Worlds beside worlds", lede: "Other universes, other creators, other Ayodhyas. The storytellers used them to ask how much room one person takes up." },
  { id: "nagas", label: "The Nagas", lede: "The serpent people live below us, in cities lit by jewels. They are proud, loyal, wronged and dangerous, which is to say they are a family." },
];

export const QUIET = [
  // ---------------- Who is asking? ----------------
  {
    id: "last-light", group: "self", image: "hanuman-sun", agent: "atman",
    title: "When every light has gone out, what do you see by?",
    line: "A king keeps asking, and the sage keeps losing lamps.",
    answer: [
      "King Janaka once won the right to ask the sage Yajnavalkya anything he liked, whenever he liked. It is a dangerous thing to give a clever man. He starts gently: what is the light of man? The sun, says the sage. By it we sit, move about, work and come home.",
      "And when the sun has set? The moon. And when the moon has set? Fire. And when the fire is out? Sound: when you can't see your own hand, you walk towards a voice. Janaka agrees each time, and each time takes the lamp away.",
      "Then the last one. No sun, no moon, no fire, and the voice has gone quiet. What is left to see by? The Self, says Yajnavalkya. It was the light you were using all along. He points to dreams, where a whole lit world appears behind closed eyes with nothing to light it but the dreamer.",
    ],
    quote: "The Self indeed is his light; for, having the Self alone as his light, man sits, moves about, does his work, and returns.",
    cite: "Brihadaranyaka Upanishad, The Upanishads Vol. 2, Müller, pp. 220–222",
    sit: "Close your eyes and picture your front door. What is lighting it?",
    ask: "What does Yajnavalkya tell King Janaka is the light of man when the sun, moon and fire are gone?",
  },
  {
    id: "two-birds", group: "self", image: "forest", agent: "atman",
    title: "If one part of you acts, who is the part that watches?",
    line: "Two birds share a tree. Only one of them is eating.",
    answer: [
      "The Mundaka Upanishad puts two birds on one branch. They are old friends and never apart. One is busy with the fruit. The other doesn't eat. It only looks on.",
      "Most of us know the first bird well. It wants, chooses, regrets the choice and reaches for the next one. The verse after says what comes of it: on that tree a man sits grieving, bewildered by his own helplessness.",
      "The cure is unexpected. He isn't told to stop eating, or to eat better. He looks across and sees the other bird, content, and his grief passes. Later teachers argued for centuries about whether the two are finally one. The Upanishad lets them share the tree.",
    ],
    quote: "One of them eats the sweet fruit, the other looks on without eating.",
    cite: "Mundaka Upanishad, The Upanishads Vol. 2, Müller, p. 96",
    sit: "Think of your last argument. Was there a part of you that saw it happening?",
    ask: "What do the two birds on one tree mean in the Mundaka Upanishad?",
  },
  {
    id: "maitreyi", group: "self", image: "hermitage", agent: "atman",
    title: "When you love someone, what is it that you love?",
    line: "A wife is offered half of everything, and asks a better question.",
    answer: [
      "Yajnavalkya is leaving home for the forest and wants to divide his property fairly between his two wives. Maitreyi stops him with one question. If the whole earth, full of wealth, were hers, would she be immortal by it? No, he admits. She would live as rich people live.",
      "So she asks to be told what he knows instead, and he is delighted. Come, sit down, he says. What he tells her sounds cold at first: a husband is not dear for the sake of the husband, nor a wife for the sake of the wife, nor sons, nor wealth, nor the gods. They are dear for the sake of the Self.",
      "It is easy to hear selfishness in that. He means nearly the reverse. The Self he is speaking of isn't Maitreyi's or his. It is one and the same in all of them, and what we love in anybody, he says, is that. Whoever looks for others somewhere apart from the Self has already lost them.",
    ],
    quote: "What should I do with that by which I do not become immortal?",
    cite: "Brihadaranyaka Upanishad, The Upanishads Vol. 2, Müller, pp. 166–168",
    sit: "What have you been offered, lately, in place of what you asked for?",
    ask: "What did Yajnavalkya teach Maitreyi about why a husband, a wife or wealth is dear?",
  },
  {
    id: "nachiketas", group: "self", image: "tara", agent: "atman",
    title: "Which question would Death rather you didn't ask?",
    line: "A boy is owed three wishes, and spends the last one well.",
    answer: [
      "Nachiketas arrives at Death's house and is owed three boons. The first he spends on his father, so that the old man will no longer be angry with him. The second is a fire ritual. The third is the one that matters: when a person dies, some say he is, and others say he is not. Which is it?",
      "Death tries to get out of it. Even the gods have been unsure, he says. Choose something else. Then he starts to bargain, and the bargaining gives him away: sons and grandsons who live a hundred years, elephants, gold, as much land as you like, music, and as many harvests as you care to see. Only don't ask me about dying.",
      "The boy is polite and immovable. All of that lasts till tomorrow, he says, and even the longest life is short. Death, who seems relieved to have met someone worth talking to, begins to teach him. His first lesson is that the good is one thing and the pleasant another, and a person has to choose.",
    ],
    quote: "Keep thou thy horses, keep dance and song for thyself.",
    cite: "Katha Upanishad, The Upanishads Vol. 2, Müller, pp. 61–66",
    sit: "If somebody changes the subject that quickly, what are they protecting?",
    ask: "Why did Death not want to answer Nachiketas, and what did he finally teach him?",
  },

  // ---------------- Dream and waking ----------------
  {
    id: "dream-carpenter", group: "dream", image: "ananta", agent: "atman",
    title: "Who builds the roads you walk on in a dream?",
    line: "No horses, no road, and still you arrive.",
    answer: [
      "The Brihadaranyaka treats a dream as a piece of work. Someone falls asleep, takes along some material from the whole wide world, breaks it up, and builds it again. The chariots aren't real, nor the horses, nor the roads. Yet somebody made them, and made the happiness of the ride as well.",
      "Gaudapada, much later, and the commentary on him pressed on the sore spot. You say waking is real because waking things work: food fills you. But go to bed after a full dinner and you may dream of starving. Eat a feast in the dream and you wake up hungry. Each kind of food works only on its own side of the door.",
      "He concludes that waking is no more solid than dreaming, which is further than most of us will follow him, and other schools of Vedanta said so loudly. His question survives the disagreement. The test you would use to prove you are awake is one you have already passed while asleep.",
    ],
    quote: "There are no (real) chariots in that state, no horses, no roads, but he himself sends forth (creates) chariots, horses, and roads.",
    cite: "Brihadaranyaka Upanishad, The Upanishads Vol. 2, Müller, p. 222; Gaudapada's argument, Mandukya, Dvivedi, p. 98",
    sit: "Has a dream ever changed how you treated someone the next day? Then in what sense was it unreal?",
    ask: "How do the Upanishads and Gaudapada compare dreaming with waking?",
  },
  {
    id: "gadhi", group: "dream", image: "gajendra", agent: "katha",
    title: "If a dream leaves witnesses, was it a dream?",
    line: "A man ducks under the water and comes up a lifetime later.",
    answer: [
      "Gadhi asks Vishnu to show him maya, the power that makes the world appear. Vishnu agrees and leaves, and for some days nothing happens. Then Gadhi goes to bathe, puts his head under, and forgets his prayers. He sees himself dead at home, his mother holding him, his body burned.",
      "He is born again among outcastes. He grows up, marries, has children, and outlives them all. Wandering, he comes to a country whose king has died, where the royal elephant is let loose to choose the next one. It chooses him. He rules well for eight years, until an old friend greets him in the street by his old name. The court is horrified to learn who has been ruling it. The story ends in fire, theirs and then his.",
      "Gadhi lifts his head from the pool. About an hour and a half has gone by. A strange dream, he thinks, until a thin and tired guest comes to stay. Why so thin? He has been doing penance, says the guest, after a stay in a far country, where the king turned out to be an outcaste, and so many burned.",
    ],
    quote: "Muni Gadhi was surprised and internally convinced that it was his own history that was referred to by the stranger.",
    cite: "Laghu Yoga Vasishtha, Aiyer, pp. 400–408",
    sit: "He was the same man in the pool and on the throne. What had changed, apart from what people called him?",
    ask: "What did Gadhi see under the water when he asked Vishnu to show him maya?",
  },
  {
    id: "gargi", group: "dream", image: "bharadvaja", agent: "atman",
    title: "Is there a question too big to ask?",
    line: "Gargi pulls one thread, and keeps pulling.",
    answer: [
      "At King Janaka's court the scholars are taking turns to test Yajnavalkya. Gargi, daughter of Vachaknu, asks about weaving. Everything here is woven on water, like warp and woof. What is water woven on? Air, he says. And air?",
      "She goes up through the whole cosmos like that, one loom at a time: the sky, the worlds of the Gandharvas, the sun, the moon, the stars, the gods, Indra, Prajapati, and finally the worlds of Brahman. And what, she asks, are those woven on?",
      "There he stops her, and not gently. You are asking too much about something that isn't to be reached by asking. She falls silent. It is not her last word, though: before the debate is over she stands up again with two more questions, and tells the room beforehand that if he can answer those, nobody will beat him.",
    ],
    quote: "Do not ask too much, lest thy head should fall off.",
    cite: "Brihadaranyaka Upanishad, The Upanishads Vol. 2, Müller, pp. 188–189 and 195–196",
    sit: "Was that a warning, or the honest edge of what he knew?",
    ask: "What did Gargi ask Yajnavalkya about what the worlds are woven on, and why did he stop her?",
  },

  // ---------------- Worlds beside worlds ----------------
  {
    id: "crow", group: "worlds", image: "coronation", agent: "loka",
    title: "If this has all happened before, is it still your choice?",
    line: "An old crow has seen Rama born eleven times.",
    answer: [
      "On a branch near the top of Mount Meru lives a crow called Bhusunda, older than the world. When a creation burns he leaves his nest, waits it out in stillness, and comes back when there is a tree again. The sage Vasishtha climbs up to ask what he has seen.",
      "Everything, and more than once. An earth that was all one forest. An earth that was all mountains. The ocean of milk churned twelve times. Twelve Valmikis, each composing the Ramayana. In this creation Rama has come for the eleventh time. He adds, very courteously, that he and Vasishtha have met like this before.",
      "He is not saying that everything repeats like a wheel. The mountains, the stars and the duties of each age come out differently, he says. The names return and the worlds don't match. And he, who has watched them all go by, is asked how he has escaped death. By wanting nothing, is roughly his answer.",
    ],
    quote: "This is the eighth time we have met together thus.",
    cite: "Laghu Yoga Vasishtha, Aiyer, pp. 515–527",
    sit: "If you knew you had met someone eight times before, what would you say differently this time?",
    ask: "What has the crow Bhusunda seen in earlier creations, and how many Ramas does he remember?",
  },
  {
    id: "another-brahma", group: "worlds", image: "gods-feast", agent: "loka",
    title: "What would a creator say on meeting another one?",
    line: "Brahma, Vishnu and Shiva take a trip, and find their seats taken.",
    answer: [
      "The Devi Bhagavata lifts Brahma, Vishnu and Shiva into a flying car and takes them sightseeing. In a high city sits a Brahma, with the Vedas gathered round him. The two others turn to their Brahma. Who is that? He has no idea. He is no longer sure who he is.",
      "They fly on. On a snowy mountain a five-faced Shiva is riding out on his bull. In a third place a blue Vishnu sits on Garuda, with Lakshmi fanning him. Each god in the car has now met himself. They look at one another and say nothing, which is probably wise.",
      "The car comes down at last on an island of gems, where the Goddess is sitting. In the shine of her toenail they see the entire universe, themselves included. Vishnu does the arithmetic out loud: if there was another of each of us in what we saw, who knows how many more there are? The story belongs to worshippers of the Goddess, and it makes their point for them with some relish.",
    ],
    quote: "I do not know who is this Brahmâ? Who am I? and who is He?",
    cite: "Devi Bhagavata Purana, Vijnanananda, pp. 96–99",
    sit: "How much of what you call yourself is your seat?",
    ask: "What happened when Brahma, Vishnu and Shiva met another Brahma, Vishnu and Shiva in the Devi Bhagavata?",
  },
  {
    id: "many-ayodhyas", group: "worlds", image: "birth", agent: "loka",
    title: "How many Ayodhyas are there?",
    line: "A crow falls into a laughing child and finds universes.",
    answer: [
      "Tulsidas tells this one through another crow, Kaka Bhushundi, who loves to play in the palace yard with Rama when Rama is very small. One day the child reaches for him. The crow flies off, as far as Brahma's heaven, and through the seven folds of the universe. Whenever he looks back, the little hand is two fingers' breadth behind him.",
      "He shuts his eyes in terror, opens them in Ayodhya, and falls down the laughing child's throat. Inside are universes past counting. Each has its own Brahma, its own Shiva, its own stars, its own creatures of quite different shapes. Each has its own Ayodhya on its own Sarayu, with a Dasharatha and a Bharata. He stays a hundred years in each.",
      "Everything varies except one thing. Among all those worlds he never finds a different Rama. Then the child laughs again, and out he comes. He has been gone for about two hours. Offered any gift he likes, he asks only for faith, since the rest, he says, would be like a table of condiments with no salt.",
    ],
    quote: "In each universe I stayed a hundred years",
    cite: "Ramcharitmanas, Growse, pp. 611–613",
    sit: "The Yoga Vasishtha's crow counts eleven Ramas. This one finds a single Rama everywhere. Which would comfort you more?",
    ask: "What did the crow Kaka Bhushundi see inside the child Rama, and how many universes were there?",
  },
  {
    id: "ten-brothers", group: "worlds", image: "brahma-calves", agent: "loka",
    title: "What if your world is somebody's daydream?",
    line: "Brahma wakes up to begin creation and finds it done.",
    answer: [
      "Brahma gets up one morning, after a night as long as an age, ready to make a world. He looks out, and the sky is already full of them. He doesn't remember doing it. So he beckons to one of the suns and asks, with what dignity he can manage, who is responsible.",
      "The sun explains. There were ten brothers, sons of a Brahmin named Indu, who lost their parents and wondered what would be worth becoming. A chief? Too small. An emperor? Also small. Even the king of the gods didn't satisfy them. They decided to be Brahma. They sat down, held the one thought that all creation came out of them, and kept holding it for ages, until it did.",
      "So now there are ten Brahmas with ten worlds, and nobody had told the first one. Vasishtha gives Rama the moral plainly: the mind makes what it lives in. He offers it as a teaching about bondage and freedom. He isn't giving Rama a report on the sky.",
    ],
    quote: "Out of the ten creations of ten Suns, I am one.",
    cite: "Laghu Yoga Vasishtha, Aiyer, pp. 189–193",
    sit: "What single thought have you held for years, and what has it built?",
    ask: "How did the ten sons of the Brahmin Indu become ten Brahmas with ten worlds?",
  },

  // ---------------- The Nagas ----------------
  {
    id: "kaliya", group: "nagas", image: "kaliya", agent: "nyaya",
    title: "Can you blame a snake for its poison?",
    line: "Beaten under Krishna's dancing feet, Kaliya argues his case.",
    answer: [
      "The serpent king Kaliya has settled in a pool of the Yamuna, and his venom has ruined it. Trees wither on the banks. Birds are scorched in the air above. Krishna, still a boy, ties his clothes tight, jumps in, and in the end dances on the great hood each time it tries to rise.",
      "Kaliya's wives plead for him first, and they plead well: he is small, you hold up the world, where is the contest? Then the beaten serpent speaks, and it is one of the boldest defences in the Puranas. You made everything, he says, its kind and its nature. You made snakes crooked. If I had acted otherwise, then I would have deserved punishment.",
      "Krishna doesn't answer the argument. He doesn't kill Kaliya either. He sends him off to the sea with his whole family, and promises that Garuda will leave him alone when he sees the footprints on his hood. The river is clean, and the question is still in the water.",
    ],
    quote: "I am born in that race, so I am also wily, which is the characteristic of my own race, so I am not to blame in this, O Achyuta.",
    cite: "Vishnu Purana, Dutt, pp. 403–408",
    sit: "Where does your own nature stop being an explanation and start being an excuse?",
    ask: "Was it fair to punish Kaliya if God made serpents poisonous? What does Kaliya say in his own defence?",
  },
  {
    id: "patala", group: "nagas", image: "madhu-kaitabha", agent: "loka",
    title: "What if the world below is lovelier than heaven?",
    line: "Narada comes home from the underworld and can't stop praising it.",
    answer: [
      "Patala is not hell. The Vishnu Purana is firm about this and gives hell its own chapter afterwards. Patala is seven regions under the earth, with soil of white, black, purple, yellow, sand, stone and gold, and palaces beyond number. Nagas live there, wearing jewels that shine for them.",
      "Narada, who goes everywhere, comes back and tells the gods to their faces that it beats heaven. The sun gives light there without heat, and the moon without cold. There are forests, lotus ponds, cuckoos, lutes and good wine, and nobody notices the time go by. How the gods took it is not recorded.",
      "Beneath it all lies Shesha, the serpent without end, a thousand hoods bright with gems, carrying the earth on his head as lightly as a garland. When he yawns, the ground shakes, with its oceans and its forests. The Purana calls him a form of Vishnu himself. What we stand on, in this picture, is alive, and holding still for us.",
    ],
    quote: "By day, the rays of the sun diffuse joy and not heat; by night the moon diffuses illumination and not cold.",
    cite: "Vishnu Purana, Dutt, pp. 151–153",
    sit: "Who has been holding something up for you so quietly that you took it for the ground?",
    ask: "What did Narada say about Patala, where the Nagas live, and how does Shesha hold up the earth?",
  },
  {
    id: "wager", group: "nagas", image: "garuda", agent: "katha",
    title: "Would you lie if your mother asked you to?",
    line: "One bet about a horse, and a quarrel that never ends.",
    answer: [
      "Two wives of the sage Kashyapa look up at the horse that draws the sun. White, says Vinata. Black, says Kadru, and proposes a wager: the loser will be the other's slave. Kadru is the mother of the snakes. She goes home and asks her sons to wrap themselves round the horse until it looks black.",
      "Some of them refuse. Their own mother curses them to die in a fire that has not yet been lit. The rest do as they are told. Vinata looks up, sees a black horse, and becomes a slave.",
      "Her son is Garuda. The price of her freedom is the nectar of the gods, so he fights his way through heaven and brings it. The snakes go to bathe before drinking, and Indra takes the jar back. All they can do is lick the sharp grass where it stood, and it splits their tongues. The Purana says that is why a snake's tongue is forked, and it began with a lie.",
    ],
    quote: "At this some snakes replied “That cannot be.”",
    cite: "Devi Bhagavata Purana, Vijnanananda, pp. 89–90",
    sit: "The ones who said no were cursed for it. Were they wrong to say it?",
    ask: "How did Kadru, the mother of the Nagas, cheat Vinata in the wager over the sun's horse?",
  },
  {
    id: "snake-sacrifice", group: "nagas", image: "vamana", agent: "nyaya",
    title: "Does revenge ever finish?",
    line: "A king burns the world's snakes, until a boy asks him to stop.",
    answer: [
      "King Janamejaya's father died of a snakebite, by a sage's curse and the fang of the serpent Takshaka. A Brahmin with a grudge of his own tells the king what a dutiful son would do. So Janamejaya builds a fire altar, and the priests begin to call every snake on earth into the flames.",
      "Takshaka runs to Indra, who gives him his own seat and tells him not to be afraid. The priests simply call Indra too. Then a boy walks in and praises the king so well that he is promised a wish. His name is Astika. His father is a human sage and his mother is a Naga, so both sides of this war are his family. Stop, he says. The king has given his word, and he stops.",
      "What comes after is seldom told. They recite the whole Mahabharata to Janamejaya to cheer him up, and it doesn't work. He has had his fire and he is still miserable. Earlier, a harmless water snake had tried to explain it to another avenger, lying under his raised club: it was a different kind that bit you. I only look like them.",
    ],
    quote: "I do not bite; those who bite are a different class of snakes",
    cite: "Devi Bhagavata Purana, Vijnanananda, pp. 86–90",
    sit: "Whom have you been angry with, because they look like the one who hurt you?",
    ask: "How did Astika stop King Janamejaya's snake sacrifice, and did the revenge bring the king peace?",
  },
  {
    id: "surasa", group: "nagas", image: "ashoka-grove", agent: "katha",
    title: "When is it wiser to become small?",
    line: "The mother of the Nagas opens her mouth, and Hanuman does the sum.",
    answer: [
      "Halfway across the sea to Lanka, Hanuman finds his way blocked by an enormous mouth. It belongs to Surasa, mother of the Nagas. The gods have asked her to test him. Nobody passes, she says, except through here. Brahma promised me that.",
      "He explains politely that he is on an errand and offers to come back later to be eaten. She isn't interested. So he grows to ten leagues, and her jaws open to twenty. He grows to fifty, and they open wider. It is an argument like any other: each side gets bigger, and nobody gets anywhere.",
      "Then he shrinks to less than the size of a thumb, darts in, turns round, and is out before the mouth can close. He has kept her rule to the letter and lost nothing. He bows, or at least he smiles. She takes her own shape and blesses him. She had never been his enemy.",
    ],
    quote: "Then smaller than a thumb became, / Shrunk by his power, the Vánar's frame.",
    cite: "Valmiki Ramayana, Griffith, pp. 1417–1419",
    sit: "Which quarrel of yours is still growing because neither of you will shrink?",
    ask: "How did Hanuman get past Surasa, the mother of the Nagas?",
  },
  {
    id: "serpent-bonds", group: "nagas", image: "monkey-battle", agent: "katha",
    title: "Why did Rama need to be rescued?",
    line: "The hero lies bound in living arrows, and nobody can untie him.",
    answer: [
      "In the dark of the first night's fighting at Lanka, Indrajit makes himself invisible and shoots arrows that are really serpents. They wind round Rama and Lakshmana until neither can move. The brothers fall. Their army stands about them and weeps. Vibhishana, who gave up everything to join this side, thinks it is finished.",
      "Medicines are discussed. Hanuman may have to be sent for herbs. Then the wind rises, the sea heaves, and Garuda arrives, the great bird whom every serpent fears. The arrows remember what they are and flee. He passes his wing over the two faces, and the wounds close.",
      "Rama, sitting up, asks his rescuer who he is. He truly doesn't know. A friend, says Garuda, who has loved you from of old, and he goes without explaining further. Devotees know that Garuda is Vishnu's own bird, and smile. Valmiki's hero simply says thank you. He had needed help, and it came.",
    ],
    quote: "Those arrows fixed in every limb / Were mighty snakes, transformed by him.",
    cite: "Valmiki Ramayana, Griffith, pp. 1644–1661",
    sit: "When did you last let somebody untie you?",
    ask: "How did Garuda free Rama and Lakshmana from Indrajit's serpent arrows?",
  },
  {
    id: "rope", group: "nagas", image: "shankara", agent: "atman",
    title: "What are you afraid of that was never there?",
    line: "The best-known snake in Indian philosophy is a piece of rope.",
    answer: [
      "Dusk, a path, something coiled on the ground. A man runs from it, shaking. Shankara tells the story in a few lines, and Vedanta has been telling it ever since. A second man calls out that it is only a rope. The first stops running.",
      "Look at what happened. The fear was real, and so were the pounding heart and the running feet. The snake was not. Nobody killed it, and nobody drove it away, because it had never come. Nothing about the rope changed at all, whether he was running or standing still.",
      "Shankara thinks our whole sense of being a small, separate, threatened person is a mistake of this kind, and that it ends the same way, by seeing. Other teachers of Vedanta, Ramanuja among them, answered that the world is no such mirage. On the ordinary fears, the ones that visit at three in the morning, both sides would hand you the same lamp.",
    ],
    quote: "Do not be afraid, it is only a rope, not a snake",
    cite: "Vedanta Sutras with Shankara's commentary, Thibaut, Part 1, p. 385",
    sit: "What would you need to see, clearly and up close, to stop running?",
    ask: "Explain the rope and the snake in Shankara's Vedanta: what is the fear, and what ends it?",
  },
];

export const quietById = (id) => QUIET.find((q) => q.id === id) || null;
