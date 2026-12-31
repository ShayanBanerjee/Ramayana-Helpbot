/*
 * The backend asks the model to end with a "## You might also ask" list (see
 * USER_PROMPT_TEMPLATE in src/prompts.py). Pulling it out of the Markdown lets the
 * page show those questions as buttons. Models vary the heading and the bullets, and
 * sometimes write another section after the list; that text stays in the answer.
 */
const HEADING = /^#{0,6}\s*\*{0,2}(?:you might also ask|follow-?up questions):?\*{0,2}:?\s*$/i;
const ITEM = /^(?:[-*•]|\d+[.)])\s+/;

export function splitFollowUps(text) {
  const lines = (text || "").split("\n");
  let at = lines.findIndex((l) => HEADING.test(l.trim()));
  if (at < 0) {
    // Small models sometimes drop the heading and just end on a list of questions.
    let from = lines.length;
    while (from > 0 && (!lines[from - 1].trim() || (ITEM.test(lines[from - 1].trim()) && /\?$/.test(lines[from - 1].trim())))) from--;
    const questions = lines.slice(from).filter((l) => l.trim());
    if (questions.length < 2 || from === 0) return { answer: text || "", followUps: [] };
    lines.splice(from, 0, ""); // stands where the heading would be
    at = from;
  }

  const followUps = [];
  let end = at + 1;
  for (; end < lines.length; end++) {
    const line = lines[end].trim();
    if (ITEM.test(line)) followUps.push(line.replace(ITEM, "").replace(/^\((.*)\)$/, "$1").trim());
    else if (line) break;
  }
  const answer = [...lines.slice(0, at), ...lines.slice(end)].join("\n").trim();
  return { answer: answer || text, followUps: followUps.filter(Boolean) };
}

/*
 * Two reflections stand after the answer under their own headings (LENSES in src/prompts.py). They are
 * ways of thinking and not from the books, so the page draws them apart: this takes them out.
 */
const LENS = [
  { id: "science", heading: /^#{1,6}\s*\**\s*(?:as|how|what) an? scientist might think.*$/i },
  { id: "today", heading: /^#{1,6}\s*\**\s*in today['’]?s life.*$/i },
];
const ANY_HEADING = /^#{1,2}\s/;

export function readAnswer(text) {
  const { answer: whole, followUps } = splitFollowUps(text);
  const kept = [];
  const lenses = [];
  let into = kept;
  for (const line of whole.split("\n")) {
    const lens = LENS.find((l) => l.heading.test(line.trim()));
    if (lens) {
      lenses.push({ id: lens.id, lines: [] });
      into = lenses[lenses.length - 1].lines;
    } else {
      if (into !== kept && ANY_HEADING.test(line)) into = kept;
      into.push(line);
    }
  }
  return {
    // The page itself is headed "answer"; the model's own heading would only say it again.
    answer: kept.join("\n").trim().replace(/^#{1,6}\s*\**answer\**:?\**\s*(?:\n|$)/i, "").trim(),
    lenses: lenses.map((l) => ({ id: l.id, text: l.lines.join("\n").trim() })).filter((l) => l.text),
    followUps,
  };
}
