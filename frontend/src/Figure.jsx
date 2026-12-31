import React, { Suspense, lazy } from "react";

const MapFigure = lazy(() => import("./MapFigure"));

export const FIGURE_KINDS = ["tree", "timeline", "map"];

/**
 * The plain lines of a drawing: "title: …", then "- label | note", two spaces deeper for each generation of
 * a tree. backend/src/figures.py writes and checks them. While an answer streams the last line may be half
 * there, which is fine: it fills in.
 */
export function readFigure(source) {
  let title = "";
  const rows = [];
  for (const line of source.split("\n")) {
    const row = line.match(/^(\s*)[-*•]\s+(.+)$/);
    if (row) {
      const [label, ...note] = row[2].split("|");
      if (label.trim()) rows.push({ depth: Math.floor(row[1].length / 2), label: label.trim(), note: note.join("|").trim(), children: [] });
    } else if (!rows.length && /^\s*title:/i.test(line)) title = line.replace(/^\s*title:\s*/i, "");
  }
  return { title, rows };
}

/** Rows with depths, as nested branches. */
export function branches(rows) {
  const roots = [];
  const path = [];
  for (const row of rows) {
    const node = { ...row, children: [] };
    path.length = Math.min(row.depth, path.length);
    (path.length ? path[path.length - 1].children : roots).push(node);
    path.push(node);
  }
  return roots;
}

function Branch({ nodes }) {
  return (
    // A line of only children runs straight down; the tree steps to the side only where it divides.
    <ul className={nodes.length > 1 ? "treeSplit" : "treeLine"}>
      {nodes.map((n, i) => (
        <li key={i}>
          {/^(…|\.\.\.)$/.test(n.label) ? (
            <span className="treeGap">{n.note || "some generations later"}</span>
          ) : (
            <span className="treeName"><b>{n.label}</b>{n.note && <small>{n.note}</small>}</span>
          )}
          {n.children.length > 0 && <Branch nodes={n.children} />}
        </li>
      ))}
    </ul>
  );
}

const WHAT = { tree: "Family tree", timeline: "Timeline", map: "Route on the map" };

/** A drawing inside an answer. */
export default function Figure({ kind, source }) {
  const { title, rows } = readFigure(source);
  if (!rows.length) return null;
  return (
    <figure className={"figure " + kind} aria-label={title ? `${WHAT[kind]}: ${title}` : WHAT[kind]}>
      {title && <figcaption>{title}</figcaption>}
      {kind === "tree" && <div className="treeScroll"><Branch nodes={branches(rows)} /></div>}
      {kind === "timeline" && (
        <ol className="timeline">
          {rows.map((r, i) => <li key={i}><b>{r.label}</b>{r.note && <span>{r.note}</span>}</li>)}
        </ol>
      )}
      {kind === "map" && (
        <Suspense fallback={<div className="figureWait" />}>
          <MapFigure rows={rows} />
        </Suspense>
      )}
    </figure>
  );
}
