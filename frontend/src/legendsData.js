// Stories people tell about places, and what the books say beside them. Two things are kept apart in
// every entry: `scripture` is what a text records (page numbers follow the PDFs in backend/data and
// were read there; null when no indexed book tells it) and `told` says who holds the rest. Never move
// a sentence from the second to the first. `place` is an id in sacredGeography.js; `image` is a
// picture id (pictures.jsx). The entries are in legends.json because backend/src/legends.py reads them too,
// so that an answer can tell a legend it is asked about; `match` is the pattern that recognises one.

import LEGENDS from "./legends.json";

export const LEGEND_REGIONS = [
  { id: "bengal", label: "Bengal", blurb: "River mouths, cremation grounds, a raft, and a poet's unfinished line." },
  { id: "north", label: "North and east", blurb: "Kashi, Gaya, Vrindavan and Puri, and the bargains struck there." },
  { id: "south", label: "South and west", blurb: "Squirrels, berries, a very long loan, and a city under the sea." },
];

export { LEGENDS };

export const legendById = (id) => LEGENDS.find((l) => l.id === id) || null;
export const legendAt = (place) => LEGENDS.find((l) => l.place === place) || null;
export const legendsIn = (region) => LEGENDS.filter((l) => l.region === region);
