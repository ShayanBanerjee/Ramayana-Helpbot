import React from "react";
import { X, Scale, Flower2, Eye, ScrollText, Columns3, Orbit, Compass, Users, Sparkles, Atom, HandHeart, SearchCheck, Network } from "lucide-react";
import { AGENTS } from "./agentsData";
import useDismiss from "./useDismiss";

const ICONS = {
  nyaya: Scale,
  maithili: Flower2,
  atman: Eye,
  katha: ScrollText,
  tulana: Columns3,
  loka: Orbit,
  sarathi: Compass,
  vijnana: Atom,
  bhakta: HandHeart,
  tarka: SearchCheck,
  sabha: Network,
};

export function AgentIcon({ id, size = 16 }) {
  const Icon = id === "council" ? Users : ICONS[id] || Sparkles;
  return <Icon size={size} />;
}

/** Choose who answers: automatic, one specialist, a council of three, or the full Sabha of five. */
export default function Sabha({ onClose, selected, onSelect, onAsk }) {
  const panelRef = useDismiss(onClose);

  const choose = (id) => {
    onSelect(id);
    onClose();
  };

  return (
    <div className="shlokaOverlay" onClick={onClose}>
      <div
        className="shlokaPanel sabhaPanel"
        role="dialog"
        aria-modal="true"
        aria-label="Sabha"
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shlokaHeader">
          <div className="shlokaHeaderTitle">
            <span className="shlokaHeaderIcon">
              <Users size={17} />
            </span>
            <div>
              <h2>Sabha</h2>
              <p>Ten guides, each with their own books and way of reading. Pick one, let Grantha choose, or hear several at once.</p>
            </div>
          </div>
          <button className="shlokaCloseBtn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="sabhaBody">
          <div className="sabhaModes">
            <button
              type="button"
              className={"sabhaMode" + (!selected ? " active" : "")}
              aria-pressed={!selected}
              onClick={() => choose(null)}
            >
              <AgentIcon id={null} size={18} />
              <span>
                <b>Let Grantha choose</b>
                <small>Each question goes to the guide who fits it.</small>
              </span>
            </button>
            <button
              type="button"
              className={"sabhaMode" + (selected === "council" ? " active" : "")}
              aria-pressed={selected === "council"}
              onClick={() => choose("council")}
            >
              <AgentIcon id="council" size={18} />
              <span>
                <b>Convene the council</b>
                <small>Three guides answer at the same time, then compare.</small>
              </span>
            </button>
            <button
              type="button"
              className={"sabhaMode" + (selected === "sabha" ? " active" : "")}
              aria-pressed={selected === "sabha"}
              onClick={() => choose("sabha")}
            >
              <AgentIcon id="sabha" size={18} />
              <span>
                <b>Full Sabha</b>
                <small>Five at once: a guide, a devotee, a sceptic, a comparer or scientist, and the character concerned.</small>
              </span>
            </button>
          </div>

          <div className="sabhaGrid">
            {AGENTS.map((a) => (
              <article key={a.id} className={"sabhaCard" + (selected === a.id ? " active" : "")}>
                <button
                  type="button"
                  className="sabhaPick"
                  aria-pressed={selected === a.id}
                  aria-label={`Choose ${a.name}, ${a.role}`}
                  onClick={() => choose(a.id)}
                >
                  <span className="sabhaIcon">
                    <AgentIcon id={a.id} size={18} />
                  </span>
                  <span className="sabhaName">
                    {a.name} <span lang="sa">{a.devanagari}</span>
                  </span>
                  <span className="sabhaRole">{a.role}</span>
                  <span className="sabhaBlurb">{a.blurb}</span>
                </button>
                <button
                  type="button"
                  className="sabhaSample"
                  onClick={() => {
                    onAsk(a.sample, { agent: a.id });
                    onClose();
                  }}
                >
                  {a.sample}
                </button>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
