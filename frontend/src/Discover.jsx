import React, { useState } from "react";
import { ExternalLink } from "lucide-react";
import Room from "./Room";
import { StoryCard } from "./cards";
import { Credit, Picture } from "./pictures";
import { KINDS, STORIES, storiesFor } from "./stories";
import { SCHOLARS, UNIVERSE, universeById } from "./universeData";
import { SCIENCE } from "./scienceData";

const TABS = [
  { id: "today", label: "Today" },
  { id: "universe", label: "The universe" },
  { id: "scholars", label: "From the scholars" },
  { id: "all", label: "Every story" },
];

function Universe({ story, onAsk, onOpen, onClose }) {
  const beside = SCIENCE.find((s) => s.id === story.science);
  return (
    <article className="universeEntry">
      <figure>
        <Picture id={story.image} />
        <figcaption><Credit id={story.image} /></figcaption>
      </figure>
      <h3>{story.title}</h3>
      {story.story.map((p) => <p key={p}>{p}</p>)}
      <blockquote>
        {story.quote.split(" / ").map((line) => <span key={line}>{line}</span>)}
        <cite>{story.cite}</cite>
      </blockquote>
      <div className="universeActions">
        <button type="button" className="btnPrimary" onClick={() => { onAsk(story.ask); onClose(); }}>Ask about this</button>
        {beside && (
          <button type="button" className="quietBtn" onClick={() => onOpen({ science: beside.id })}>
            Beside the science: {beside.title}
          </button>
        )}
      </div>
    </article>
  );
}

/** Where every story takes its turn, the sky gets its own shelf, and good books are recommended. */
export default function Discover({ initial = "today", entry = null, featured = [], onClose, onAsk, onOpen }) {
  const [tab, setTab] = useState(entry ? "universe" : initial);
  const [open, setOpen] = useState(entry);
  const [kind, setKind] = useState("library");
  const story = open && universeById(open);
  const show = (s) => (s.open.universe ? setOpen(s.open.universe) : onOpen(s.open));

  return (
    <Room
      title="Discover"
      sanskrit="अन्वेषण"
      subtitle="New stories each day, tales as wide as the sky, and the scholars worth your evening."
      label="Discover"
      art="ananta"
      focus="50% 45%"
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      back={story ? { label: "The universe", onClick: () => { setOpen(null); setTab("universe"); } } : null}
      top={open || tab}
      onClose={onClose}
    >
      {story ? (
        <Universe story={story} onAsk={onAsk} onOpen={onOpen} onClose={onClose} />
      ) : tab === "today" ? (
        <>
          <p className="roomLede">Nine stories for today. Tomorrow the next nine step forward, until every one has had its turn.</p>
          <div className="storyGrid">
            {storiesFor(9, featured).map((s, i) => <StoryCard key={s.id} story={s} large={i === 0} onClick={() => show(s)} />)}
          </div>
        </>
      ) : tab === "universe" ? (
        <>
          <p className="roomLede">
            Long before telescopes, these books imagined worlds without number. They were wondering, not measuring, and the
            wondering is still good. Each tale sits beside something astronomers have found.
          </p>
          <div className="storyGrid">
            {UNIVERSE.map((u, i) => (
              <StoryCard key={u.id} large={i === 0} onClick={() => setOpen(u.id)}
                story={{ kind: "universe", title: u.title, line: u.line, image: u.image }} />
            ))}
          </div>
        </>
      ) : tab === "scholars" ? (
        <>
          <p className="roomLede">
            Grantha answers from old translations that belong to everyone. When you want the newest scholarship, start here:
            books from university presses, trusted by people who disagree about much else.
          </p>
          <ul className="scholars">
            {SCHOLARS.map((b) => (
              <li key={b.id}>
                <h3><a href={b.url} target="_blank" rel="noreferrer">{b.title} <ExternalLink size={15} /></a></h3>
                <p className="scholarBy">{b.by}. {b.press}.</p>
                <p>{b.about}</p>
                <button type="button" className="quietBtn" onClick={() => { onAsk(b.ask); onClose(); }}>Ask Grantha: {b.ask}</button>
              </li>
            ))}
          </ul>
          <p className="roomNote">Nobody pays to be listed here, and Grantha earns nothing from these links.</p>
        </>
      ) : (
        <>
          <div className="shelfTabs">
            {KINDS.map((k) => (
              <button key={k.id} type="button" className={"shlokaTab" + (k.id === kind ? " active" : "")} aria-pressed={k.id === kind} onClick={() => setKind(k.id)}>
                {k.label}, {STORIES.filter((s) => s.kind === k.id).length}
              </button>
            ))}
          </div>
          <div className="storyGrid even">
            {STORIES.filter((s) => s.kind === kind).map((s) => <StoryCard key={s.id} story={s} onClick={() => show(s)} />)}
          </div>
        </>
      )}
    </Room>
  );
}
