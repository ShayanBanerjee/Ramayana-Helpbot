import { QUIET } from "./quietData";

// One line from a book, and where it turns up in an ordinary day. The line, its page and its question come from
// quietData.js, where each was checked against the PDF. The rest is ours. `science` is one sentence in passing, and must
// stay a thought: no findings, numbers or names, and never that a book foresaw science or that science settles one.
const LAMPS = [
  {
    quiet: "rope", title: "The rope and the snake",
    science: "A scientist might ask what it costs to take a rope for a snake, and what it saves.",
    today: "A message arrives from your manager at ten at night: \"Can we talk tomorrow?\" By midnight you have packed your desk. In the morning she asks about the holiday rota. What was the light, and why did nobody switch it on?",
  },
  {
    quiet: "two-birds", title: "Two birds on one tree",
    science: "A scientist might ask whether the second bird can be caught watching, or only heard telling of it afterwards.",
    today: "Your thumb is over the send button and the reply is magnificent. Some part of you has already read it as the other person will. Which of the two birds usually gets the phone?",
  },
  {
    quiet: "surasa", title: "The quarrel that kept growing",
    science: "A scientist might draw it as a loop that feeds itself, and look for the small move that stops it.",
    today: "The family group has forty new messages about who said what at the wedding. Each one is slightly longer than the last. What would it look like to arrive the size of a thumb?",
  },
  {
    quiet: "snake-sacrifice", title: "Those who bite are a different class",
    science: "A scientist might ask how many snakes had to be met before anything could be said about snakes.",
    today: "One bad landlord, one rude doctor, one driver from that city. You have a rule about all of them now, and it has never been tested, because you cross the road. Who is on the other side?",
  },
  {
    quiet: "nachiketas", title: "Death changes the subject",
    science: "A scientist might ask whether the boy valued the later thing more, or simply didn't believe in the horses.",
    today: "You sat down to think about whether to leave the job. Forty minutes later you know a great deal about a stranger's kitchen. Who offered you the horses, and what was the question?",
  },
];

export const THREE_LAMPS = LAMPS.map(({ quiet, ...lamp }) => {
  const { id, quote, cite, ask, agent, image } = QUIET.find((q) => q.id === quiet);
  return { ...lamp, id, quote, cite, ask, agent, image };
});

/** What each is for. Every line on Grantha's side is something the site does, so keep it true when the site changes. */
export const WHY = [
  { need: "Where the words come from", search: "Pages about the book, by whoever ranks highest that day.", here: "The book itself. Every answer names its pages, and one press opens the passage." },
  { need: "Whether the quotation is real", search: "Famous lines travel for years with the wrong name under them.", here: "Each quotation is compared, letter for letter, with the pages it came from. If one isn't found, the answer says so." },
  { need: "When the tellings disagree", search: "Usually one version, told as the only one.", here: "Valmiki, Tulsidas and the Puranas side by side, each by name." },
  { need: "When the books are silent", search: "Something will come up, whether or not it is there.", here: "It is asked to say plainly that the text doesn't tell." },
  { need: "What it means for you", search: "Ten links, and the evening is gone.", here: "Someone to think with, who remembers the last question and knows when not to joke." },
];
