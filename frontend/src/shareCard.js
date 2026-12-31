// A quotation as a picture to send to somebody: the line, the question it answered, and where it came from.
const W = 1080, H = 1350;

function lines(ctx, text, width) {
  const out = [""];
  for (const word of text.split(/\s+/)) {
    const next = `${out[out.length - 1]} ${word}`.trim();
    if (ctx.measureText(next).width <= width) out[out.length - 1] = next;
    else out.push(word);
  }
  return out;
}

/** The first block quotation in an answer, or "". */
export const firstQuote = (markdown) =>
  (markdown.match(/(?:^>.*(?:\n|$))+/m)?.[0] || "").replace(/^>\s?/gm, "").replace(/[*_]/g, "").replace(/\s+/g, " ").trim().replace(/^["“]|["”]$/g, "");

export async function shareCard({ quote, question, from }) {
  await document.fonts?.ready;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, H * 0.75);
  glow.addColorStop(0, "#fdf3dc");
  glow.addColorStop(1, "#e9c98f");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#96631c";
  for (const [inset, width] of [[44, 3], [58, 1]]) {
    ctx.lineWidth = width;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#6a2a12";
  ctx.font = '700 46px "Amita", Georgia, serif';
  ctx.fillText("Grantha", W / 2, 168);

  // As large as it can be and still leave room for the question.
  let size = 74, set;
  do {
    size -= 3;
    ctx.font = `600 ${size}px "Cormorant Garamond", Georgia, serif`;
    set = lines(ctx, `“${quote}”`, W - 240);
  } while (set.length * size * 1.24 > 700 && size > 30);
  ctx.fillStyle = "#33231a";
  let y = 610 - (set.length * size * 1.24) / 2;
  for (const line of set) ctx.fillText(line, W / 2, (y += size * 1.24));

  ctx.fillStyle = "#6b5647";
  ctx.font = '500 32px "Inter", system-ui, sans-serif';
  if (from) ctx.fillText(from, W / 2, y + 84);
  ctx.font = 'italic 600 38px "Cormorant Garamond", Georgia, serif';
  const asked = lines(ctx, question, W - 280);
  asked.slice(0, 2).forEach((line, i) => ctx.fillText(i === 1 && asked.length > 2 ? `${line}…` : line, W / 2, H - 218 + i * 46));
  ctx.font = '500 28px "Inter", system-ui, sans-serif';
  ctx.fillText("askgrantha.com", W / 2, H - 96);

  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "grantha-quotation.png" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
