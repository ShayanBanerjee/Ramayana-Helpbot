// Every story on the site as one list, so that each gets its turn on the front page.
import { LEGENDS } from "./legendsData";
import { LIBRARY } from "./libraryData";
import { QUIET } from "./quietData";
import { SCIENCE } from "./scienceData";
import { UNIVERSE } from "./universeData";

export const KINDS = [
  { id: "library", label: "Epic and Puranas" },
  { id: "legend", label: "Local legends" },
  { id: "universe", label: "The universe" },
  { id: "science", label: "Beside the science" },
  { id: "quiet", label: "Questions to sit with" },
];

const story = (kind, entry, line, open) => ({ id: `${kind}:${entry.id}`, kind, title: entry.title, line, image: entry.image, open, about: entry.ask || entry.question || "" });

export const STORIES = [
  ...LIBRARY.map((e) => story("library", e, e.question, { entry: e.id })),
  ...LEGENDS.map((l) => story("legend", l, l.line, { legend: l.id })),
  ...UNIVERSE.map((u) => story("universe", u, u.line, { universe: u.id })),
  ...SCIENCE.map((s) => story("science", s, s.scripture, { science: s.id })),
  ...QUIET.map((q) => story("quiet", q, q.line, { quiet: q.id })),
];

const BY_ID = new Map(STORIES.map((s) => [s.id, s]));

// A fixed shuffle, so that neighbours in the queue are of different kinds.
const scatter = (id) => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const QUEUE = [...STORIES].sort((a, b) => scatter(a.id) - scatter(b.id));

export const dayNumber = (date = new Date()) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);

/**
 * The stories for one day: the superuser's choices first, then the next in the queue. The queue moves
 * on by `n` each day, so no story waits longer than STORIES.length / n days.
 */
export function storiesFor(n, featured = [], date = new Date()) {
  const chosen = featured.map((id) => BY_ID.get(id)).filter(Boolean).slice(0, n);
  const start = (dayNumber(date) * n) % QUEUE.length;
  const inTurn = [...QUEUE.slice(start), ...QUEUE.slice(0, start)].filter((s) => !chosen.includes(s));
  return [...chosen, ...inTurn].slice(0, n);
}

/** `n` items of any list, moving on each day. */
export function turn(list, n, date = new Date()) {
  const start = (dayNumber(date) * n) % list.length;
  return [...list.slice(start), ...list.slice(0, start)].slice(0, n);
}
