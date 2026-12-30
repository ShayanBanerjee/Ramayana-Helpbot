import React, { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import useDismiss from "./useDismiss";

/**
 * A pothi: palm-leaf folios strung between two carved wooden boards. Shows the
 * actual passages an answer was drawn from. `passage` is null for texts the
 * backend won't quote at length (uploads, modern translations) — those folios
 * keep their citation and say why the text is missing.
 */
export default function Manuscript({ sources, startAt = 0, displayName, onClose }) {
  const [i, setI] = useState(startAt);
  const panelRef = useDismiss(onClose);
  const leaf = sources[i];
  const last = sources.length - 1;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight") setI((n) => Math.min(last, n + 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  return (
    <div className="shlokaOverlay pothiOverlay" onClick={onClose}>
      <div
        className="pothi"
        role="dialog"
        aria-modal="true"
        aria-label="Manuscript of passages"
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pothiBoard top">
          <span lang="sa">ग्रन्थ</span>
          <button type="button" className="pothiClose" onClick={onClose} title="Close manuscript">
            <X size={18} />
          </button>
        </div>

        <div className="pothiLeaf" key={i}>
          <span className="pothiHole left" aria-hidden="true" />
          <span className="pothiHole right" aria-hidden="true" />
          <div className="pothiText">
            <h2>{displayName(leaf.source_file)}</h2>
            <p className="pothiPage">Page {String(leaf.page ?? "unknown")}</p>
            {leaf.passage ? (
              <p className="pothiPassage">{leaf.passage}</p>
            ) : (
              <p className="pothiWithheld">
                This passage informed the answer, but its full text isn't shown here. Only public-domain books in
                Grantha's own library are reproduced.
              </p>
            )}
            {leaf.passage && <p className="pothiNote">Transcribed by machine from a scanned book, so expect small errors.</p>}
          </div>
        </div>

        <div className="pothiBoard bottom">
          <button type="button" onClick={() => setI(i - 1)} disabled={i === 0} title="Previous leaf">
            <ChevronLeft size={18} />
          </button>
          <span aria-live="polite">
            Leaf {i + 1} of {sources.length}
          </span>
          <button type="button" onClick={() => setI(i + 1)} disabled={i === last} title="Next leaf">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
