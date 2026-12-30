import React, { useEffect, useRef, useState } from "react";
import { X, ArrowLeft, Drama, MessageCircle, Network } from "lucide-react";
import { ART, artUrl } from "./libraryData";
import { CIRCLES, PERSONAS, personaById } from "./personasData";
import { Mandala } from "./DivineAmbience";
import useDismiss from "./useDismiss";

/** A painting where there is one; otherwise the first letter of their name, on a mandala. */
export function Portrait({ persona, className = "", small = false }) {
  if (persona.image) return <img className={className} src={artUrl(persona.image, small)} alt="" loading="lazy" />;
  return (
    <span className={"portraitGlyph " + className} aria-hidden="true">
      <Mandala />
      <span lang="sa">{persona.devanagari}</span>
    </span>
  );
}

export function PersonaCard({ persona, onClick }) {
  return (
    <button type="button" className={"personaCard " + persona.circle} onClick={onClick}>
      <Portrait persona={persona} className="libraryCardArt" small />
      <span className="libraryCardText">
        <b>{persona.name}</b>
        <span>{persona.epithet}</span>
      </span>
    </button>
  );
}

function Testimony({ persona: p, onAsk }) {
  const [question, setQuestion] = useState("");
  const divine = p.id === "ishvara";
  const speak = (text) => onAsk(text, { persona: p.id });

  return (
    <article className="folio">
      <figure className="folioArt">
        <Portrait persona={p} />
        {p.image && <figcaption>{ART[p.image].credit}</figcaption>}
      </figure>
      <div className="folioText">
        <p className="personaSanskrit" lang="sa">{p.devanagari}</p>
        <h3>{p.name}</h3>
        <p className="folioLede">{p.epithet}</p>

        <h4 className="pleaHead">{divine ? "The question" : "The charge"}</h4>
        <p className="charge">{p.charge}</p>
        <h4 className="pleaHead">{divine ? "What the books show" : "The answer"}</h4>
        <p>{p.plea}</p>

        <blockquote className="folioVoice">
          <b>{divine ? "In the Gita's words" : "In the poem's words"}</b>
          <p>{p.quote.split(" / ").map((line, i) => <span key={i}>{line}</span>)}</p>
          <cite>{p.cite}</cite>
        </blockquote>

        <div className="twoReadings">
          <div>
            <h4>A believer hears</h4>
            <p>{p.believer}</p>
          </div>
          <div>
            <h4>A sceptic hears</h4>
            <p>{p.sceptic}</p>
          </div>
        </div>

        <h4 className="folioAskTitle">{divine ? "Ask, and hear what scripture says" : `Speak with ${p.name}`}</h4>
        {divine && (
          <p className="voiceNote">
            Grantha composes this voice from what the texts attribute to God. It is a way of reading them, not a revelation.
          </p>
        )}
        <div className="folioAsks">
          {p.asks.map((q) => (
            <button key={q} type="button" className="folioAsk" onClick={() => speak(q)}>
              <MessageCircle size={16} />
              <span>{q}</span>
            </button>
          ))}
          <button
            type="button"
            className="folioAsk council"
            onClick={() => onAsk(divine ? p.charge : `${p.name} is accused: "${p.charge}" Is the accusation fair?`, { mode: "sabha" })}
          >
            <Network size={16} />
            <span>
              Put it to the full Sabha
              <small>Five voices at once, devotee and sceptic included</small>
            </span>
          </button>
        </div>
        <form
          className="personaForm"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) speak(question.trim());
          }}
        >
          <input
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={divine ? "Ask your own question" : `Ask ${p.name} anything`}
            aria-label={divine ? "Ask your own question" : `Ask ${p.name} anything`}
          />
          <button type="submit" className="btnPrimary" disabled={!question.trim()}>Ask</button>
        </form>
      </div>
    </article>
  );
}

/** Drishti: every major character makes their own case, and so does God. */
export default function Drishti({ onClose, onAsk, initial = null }) {
  const [openId, setOpenId] = useState(initial);
  const persona = personaById(openId);
  const panelRef = useDismiss(onClose);
  const bodyRef = useRef(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [openId]);

  return (
    <div className="shlokaOverlay" onClick={onClose}>
      <div
        className="shlokaPanel libraryPanel"
        role="dialog"
        aria-modal="true"
        aria-label="Drishti: points of view"
        tabIndex={-1}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shlokaHeader">
          <div className="shlokaHeaderTitle">
            {persona ? (
              <button type="button" className="libraryBack" onClick={() => setOpenId(null)}>
                <ArrowLeft size={16} /> All voices
              </button>
            ) : (
              <>
                <span className="shlokaHeaderIcon">
                  <Drama size={17} />
                </span>
                <div>
                  <h2>Drishti</h2>
                  <p>Nobody in this story thinks they are the villain. Hear each one out, then ask them yourself.</p>
                </div>
              </>
            )}
          </div>
          <button className="shlokaCloseBtn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>
        <div className="libraryBody" ref={bodyRef}>
          {persona ? (
            <Testimony
              persona={persona}
              onAsk={(text, opts) => {
                onAsk(text, opts);
                onClose();
              }}
            />
          ) : (
            CIRCLES.map((c) => (
              <section key={c.id} className="personaCircle">
                <h3>{c.label}</h3>
                <div className="personaGrid">
                  {PERSONAS.filter((p) => p.circle === c.id).map((p) => (
                    <PersonaCard key={p.id} persona={p} onClick={() => setOpenId(p.id)} />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
