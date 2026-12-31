import React, { useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";
import Room from "./Room";
import { Credit, Picture } from "./pictures";
import { PERSONAS, shlokasFor } from "./shlokas";
import { CHANTS } from "./chants";

/** Plays the devotional chants. They are whole chants, not recordings of the verses below. */
function ChantPlayer() {
  const [chant, setChant] = useState(CHANTS[0]);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef(null);

  const toggle = () => (playing ? audioRef.current.pause() : audioRef.current.play()?.catch(() => {}));
  const pick = (c) => {
    setChant(c);
    setPlaying(false);
    requestAnimationFrame(() => audioRef.current?.load()); // swap the source; the reader presses play again
  };

  return (
    <section className={"chantPlayer" + (playing ? " playing" : "")} aria-label="Sanskrit chants">
      <button className="chantPlay" onClick={toggle} type="button" title={playing ? "Pause" : "Play"}>
        {playing ? <Pause size={24} /> : <Play size={24} />}
      </button>
      <div className="chantNow">
        <b>{chant.title}</b>
        <span>{chant.blurb}</span>
      </div>
      <a className="chantDownload" href={chant.src} download title={`Download ${chant.title}`}>
        <Download size={18} />
      </a>
      <div className="chantList">
        {CHANTS.map((c) => (
          <button key={c.id} type="button" className={"shlokaTab" + (c === chant ? " active" : "")} aria-pressed={c === chant} onClick={() => pick(c)}>
            {c.title}
          </button>
        ))}
      </div>
      <p className="credit">
        Devotional chants, not recordings of the verses below. {chant.license}, {chant.source ? <a href={chant.source} target="_blank" rel="noreferrer">{chant.attribution}</a> : chant.attribution}
      </p>
      <audio
        ref={audioRef}
        src={chant.src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </section>
  );
}

export default function ShlokaLibrary({ onClose, onAsk }) {
  const [persona, setPersona] = useState(PERSONAS[0].id);

  const ask = (s) => {
    onAsk(
      `Tell me about this shloka and its meaning — "${s.transliteration}" (${s.source}). ` +
        `What does it teach, and how might it apply to daily life?`
    );
    onClose();
  };

  return (
    <Room
      title="Sanskrit Shloka Library"
      sanskrit="श्लोकाः"
      subtitle="Verses to keep, with their meaning and what they might ask of an ordinary day."
      art="hermitage"
      focus="50% 45%"
      tabs={PERSONAS}
      tab={persona}
      onTab={setPersona}
      onClose={onClose}
    >
      <p className="roomLede">{PERSONAS.find((p) => p.id === persona).blurb}</p>
      <div className="verseList">
        {shlokasFor(persona).map((s) => (
          <article key={s.id} className="verse">
            <figure>
              <Picture id={s.image} />
              <figcaption><Credit id={s.image} /></figcaption>
            </figure>
            <div>
              <p className="verseDeva" lang="sa">{s.devanagari.replace(/ ([।॥])/g, "\u00a0$1")}</p>
              <p className="verseRoman">{s.transliteration}</p>
              <p className="verseMeaning">{s.translation}</p>
              <cite>{s.source}</cite>
              <p>{s.explanation}</p>
              <button className="quietBtn" onClick={() => ask(s)} type="button">Ask about this</button>
            </div>
          </article>
        ))}
      </div>
      <h3 className="roomHeading">Listen</h3>
      <ChantPlayer />
    </Room>
  );
}
