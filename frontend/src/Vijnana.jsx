import React, { useEffect, useRef } from "react";
import { X, Atom, ExternalLink } from "lucide-react";
import { SCIENCE } from "./scienceData";
import useDismiss from "./useDismiss";

/** Vijnana: what the scripture says, what the research found, and where the two part. */
export default function Vijnana({ onClose, onAsk, initial = null }) {
  const panelRef = useDismiss(onClose);
  const startRef = useRef(null);

  useEffect(() => {
    startRef.current?.scrollIntoView?.({ block: "start" });
  }, []);

  return (
    <div className="shlokaOverlay" onClick={onClose}>
      <div
        className="shlokaPanel libraryPanel"
        role="dialog"
        aria-modal="true"
        aria-label="Vijnana: scripture and science"
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shlokaHeader">
          <div className="shlokaHeaderTitle">
            <span className="shlokaHeaderIcon">
              <Atom size={17} />
            </span>
            <div>
              <h2>Vijnana</h2>
              <p>Scripture beside science. Neither is asked to prove the other, and every finding links to its source.</p>
            </div>
          </div>
          <button className="shlokaCloseBtn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>
        <div className="libraryBody">
          {SCIENCE.map((s) => (
            <article key={s.id} className="scienceEntry" ref={s.id === initial ? startRef : null}>
              <h3>{s.title}</h3>
              <div className="scienceSides">
                <div className="scienceSide scripture">
                  <h4>The books say</h4>
                  <p>{s.scripture}</p>
                  <cite>{s.scriptureCite}</cite>
                </div>
                <div className="scienceSide finding">
                  <h4>Research finds</h4>
                  <p>{s.finding}</p>
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.source} <ExternalLink size={12} />
                  </a>
                </div>
              </div>
              <p className="scienceBetween">{s.between}</p>
              <button
                type="button"
                className="quietBtn"
                onClick={() => {
                  onAsk(s.ask, { agent: "vijnana" });
                  onClose();
                }}
              >
                Ask Vijnana about this
              </button>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
