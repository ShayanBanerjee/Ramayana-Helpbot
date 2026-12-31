import React from "react";
import { AGENTS } from "./agentsData";
import AgentIcon from "./AgentIcon";
import Room from "./Room";
import { Picture } from "./pictures";

/** Choose who answers: automatic, one specialist, a council of three, or the full Sabha of five. */
export default function Sabha({ onClose, selected, onSelect, onAsk, councils = true }) {
  const choose = (id) => {
    onSelect(id);
    onClose();
  };

  return (
    <Room
      title="Sabha"
      sanskrit="सभा"
      subtitle="Fourteen guides, each with their own books and way of reading. Pick one, let Grantha choose, or hear several at once."
      art="allies"
      focus="50% 58%"
      onClose={onClose}
    >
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
          disabled={!councils}
          onClick={() => choose("council")}
        >
          <AgentIcon id="council" size={18} />
          <span>
            <b>Convene the council</b>
            <small>{councils ? "Three guides answer at the same time, then compare." : "Not part of your plan."}</small>
          </span>
        </button>
        <button
          type="button"
          className={"sabhaMode" + (selected === "sabha" ? " active" : "")}
          aria-pressed={selected === "sabha"}
          disabled={!councils}
          onClick={() => choose("sabha")}
        >
          <AgentIcon id="sabha" size={18} />
          <span>
            <b>Full Sabha</b>
            <small>{councils ? "Five at once: a guide, a devotee, a sceptic, a comparer or scientist, and the character concerned." : "Not part of your plan."}</small>
          </span>
        </button>
      </div>

      {[
        { title: "Guides who show", list: AGENTS.filter((a) => a.draws) },
        { title: "Guides who argue, tell and listen", list: AGENTS.filter((a) => !a.draws) },
      ].map(({ title, list }) => (
        <section key={title} className="sabhaGroup">
          <h3 className="roomHeading">{title}</h3>
          <div className="sabhaGrid">
            {list.map((a) => (
              <article key={a.id} className={"sabhaCard" + (selected === a.id ? " active" : "")}>
                <button
                  type="button"
                  className="sabhaPick"
                  aria-pressed={selected === a.id}
                  aria-label={`Choose ${a.name}, ${a.role}`}
                  onClick={() => choose(a.id)}
                >
                  <span className="sabhaFace">
                    <Picture id={a.image} small decorative />
                    <span><AgentIcon id={a.id} size={18} /></span>
                  </span>
                  <span className="sabhaName">
                    {a.name} <span lang="sa">{a.devanagari}</span>
                  </span>
                  <span className="sabhaRole">{a.role}</span>
                  <span className="sabhaBlurb">{a.blurb}</span>
                  {a.draws && <span className="sabhaDraws">Answers with {a.draws}</span>}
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
        </section>
      ))}
    </Room>
  );
}
