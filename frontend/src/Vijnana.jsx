import React, { useEffect, useRef } from "react";
import { ExternalLink } from "lucide-react";
import Room from "./Room";
import { Credit, Picture } from "./pictures";
import { SCIENCE } from "./scienceData";

/** Vijnana: what the scripture says, what the research found, and where the two part. */
export default function Vijnana({ onClose, onAsk, initial = null }) {
  const startRef = useRef(null);

  useEffect(() => {
    startRef.current?.scrollIntoView?.({ block: "start" });
  }, []);

  return (
    <Room
      title="Vijnana"
      sanskrit="विज्ञान"
      subtitle="Scripture beside science. Neither is asked to prove the other, and every finding links to its source."
      label="Vijnana: scripture and science"
      art="trivikrama"
      focus="50% 40%"
      onClose={onClose}
    >
      {SCIENCE.map((s) => (
        <article key={s.id} className="scienceEntry" ref={s.id === initial ? startRef : null}>
          <figure>
            <Picture id={s.image} />
            <figcaption><Credit id={s.image} /></figcaption>
          </figure>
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
    </Room>
  );
}
