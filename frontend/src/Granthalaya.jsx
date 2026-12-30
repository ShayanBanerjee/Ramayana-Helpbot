import React, { useEffect, useRef, useState } from "react";
import { X, ArrowLeft, LibraryBig } from "lucide-react";
import { ART, LIBRARY, LIBRARY_SECTIONS, artUrl, libraryFor } from "./libraryData";
import { agentById } from "./agentsData";
import { AgentIcon } from "./Sabha";
import { Mandala } from "./DivineAmbience";
import useDismiss from "./useDismiss";

function Plate({ id, className = "", small = false }) {
  if (!id)
    return (
      <div className={"platePlain " + className}>
        <Mandala />
      </div>
    );
  return <img className={className} src={artUrl(id, small)} alt={ART[id].alt} loading="lazy" />;
}

function Entry({ entry, onAsk }) {
  return (
    <article className="folio">
      <figure className="folioArt">
        <Plate id={entry.image} />
        {entry.image && <figcaption>{ART[entry.image].credit}</figcaption>}
      </figure>

      <div className="folioText">
        <h3>{entry.title}</h3>
        <p className="folioLede">{entry.summary}</p>

        {entry.chapters && (
          <ol className="folioChapters">
            {entry.chapters.map((c) => (
              <li key={c.title}>
                <h4>{c.title}</h4>
                <p>{c.text}</p>
              </li>
            ))}
          </ol>
        )}

        {entry.voices.map((v) => (
          <blockquote key={v.who} className="folioVoice">
            <b>{v.who}</b>
            <p>
              {v.quote.split(" / ").map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </p>
            <cite>{v.cite}</cite>
          </blockquote>
        ))}

        {entry.body.map((p) => (
          <p key={p.slice(0, 24)}>{p}</p>
        ))}

        <h4 className="folioAskTitle">Take it further</h4>
        <div className="folioAsks">
          {entry.openQuestions.map((o) => (
            <button key={o.q} type="button" className="folioAsk" onClick={() => onAsk(o.q, { agent: o.agent })}>
              <AgentIcon id={o.agent} />
              <span>
                {o.q}
                <small>Ask {agentById(o.agent).name}</small>
              </span>
            </button>
          ))}
          <button type="button" className="folioAsk council" onClick={() => onAsk(entry.question, { council: true })}>
            <AgentIcon id="council" />
            <span>
              {entry.question}
              <small>Ask the council of three</small>
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}

/** Granthalaya — the illustrated library of hard questions and origin stories. */
export default function Granthalaya({ onClose, onAsk, initialEntry = null, initialSection = LIBRARY_SECTIONS[0].id }) {
  const [openId, setOpenId] = useState(initialEntry);
  const entry = LIBRARY.find((e) => e.id === openId) || null;
  const [section, setSection] = useState(entry?.section || initialSection);
  const panelRef = useDismiss(onClose);
  const bodyRef = useRef(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [openId, section]);

  const ask = (text, opts) => {
    onAsk(text, opts);
    onClose();
  };

  return (
    <div className="shlokaOverlay" onClick={onClose}>
      <div
        className="shlokaPanel libraryPanel"
        role="dialog"
        aria-modal="true"
        aria-label="Granthalaya"
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shlokaHeader">
          <div className="shlokaHeaderTitle">
            {entry ? (
              <button type="button" className="libraryBack" onClick={() => setOpenId(null)}>
                <ArrowLeft size={16} /> {LIBRARY_SECTIONS.find((s) => s.id === entry.section).label}
              </button>
            ) : (
              <>
                <span className="shlokaHeaderIcon">
                  <LibraryBig size={17} />
                </span>
                <div>
                  <h2>Granthalaya</h2>
                  <p>{LIBRARY_SECTIONS.find((s) => s.id === section).blurb}</p>
                </div>
              </>
            )}
          </div>
          <button className="shlokaCloseBtn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {!entry && (
          <div className="shlokaTabs">
            {LIBRARY_SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={"shlokaTab" + (s.id === section ? " active" : "")}
                aria-pressed={s.id === section}
                onClick={() => setSection(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        <div className="libraryBody" ref={bodyRef}>
          {entry ? (
            <Entry entry={entry} onAsk={ask} />
          ) : section === "paintings" ? (
            <div className="paintingWall">
              {Object.entries(ART).map(([id, art]) => (
                <button key={id} type="button" onClick={() => ask(`Tell me the story in this painting: ${art.title}. ${art.alt}.`)}>
                  <img src={artUrl(id, true)} alt={art.alt} width={art.w} height={art.h} loading="lazy" />
                  <b>{art.title}</b>
                  <span>{art.credit}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="libraryGrid">
              {libraryFor(section).map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={"libraryCard" + (e.featured ? " featured" : "")}
                  onClick={() => setOpenId(e.id)}
                >
                  <Plate id={e.image} className="libraryCardArt" small={!e.featured} />
                  <span className="libraryCardText">
                    <b>{e.title}</b>
                    <span>{e.question}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
