import React, { useRef, useState } from "react";
import { Atom, BookOpen, Building2 } from "lucide-react";
import Logo from "./Logo";
import AdSlot from "./AdSlot";
import StoryScroll from "./StoryScroll";
import useReveal from "./useReveal";
import { Mandala } from "./DivineAmbience";
import { LegendCard, PersonaCard, StoryCard } from "./cards";
import { Picture } from "./pictures";
import { agentById } from "./agentsData";
import { PERSONAS } from "./personasData";
import { LEGENDS } from "./legendsData";
import { STORIES, storiesFor, turn } from "./stories";
import { QUIET, QUIET_GROUPS } from "./quietData";
import { THREE_LAMPS, WHY } from "./lampsData";
import { SCHOLARS, UNIVERSE } from "./universeData";
import { SACRED_PLACES, MAP_H, MAP_W, at } from "./sacredGeography";
import { ART, artUrl, questionOfTheDay } from "./libraryData";

const STARTERS = [
  { label: "Who is Hanuman?", prompt: "Who is Hanuman, and what does his devotion to Rama teach us?" },
  { label: "Tell me something funny", prompt: "What is the funniest moment in the Ramayana?" },
  { label: "I have a hard choice to make", prompt: "I have a hard choice to make between what I want and what others expect of me. What would these stories say?" },
];

// Changes with the day rather than with each visit.
const SALUTATIONS = ["Jai Siya Ram", "Jai Shri Ram", "Jai Hanuman", "Ram Ram", "Jai Raghunandan"];

function Section({ title, action, onAction, children }) {
  return (
    <section className="landingSection" data-reveal>
      <header className="landingSectionHead">
        <h2>{title}</h2>
        {action && <button type="button" className="quietBtn" onClick={onAction}>{action}</button>}
      </header>
      {children}
    </section>
  );
}

/** A window onto the map: every place as a point of light. */
function MapTeaser({ onClick }) {
  return (
    <button type="button" className="mapTeaser" onClick={onClick}>
      <span className="mapTeaserSheet" aria-hidden="true">
        <img src="/sacred-map-sm.jpg" alt="" loading="lazy" />
        {SACRED_PLACES.map((p, i) => {
          const { x, y } = at(p);
          return <i key={p.id} className={p.group} style={{ left: `${(x / MAP_W) * 100}%`, top: `${(y / MAP_H) * 100}%`, "--i": i % 9 }} />;
        })}
      </span>
      <span className="mapTeaserText">
        <b>The sacred map</b>
        <span>{SACRED_PLACES.length} places, from Kailash to Lanka and east to Bengal.</span>
      </span>
    </button>
  );
}

/** One line, and three lights to read it by. The same shape as an answer, so a reader knows what to expect of one. */
function ThreeLamps({ busy, onAsk }) {
  const [id, setId] = useState(() => turn(THREE_LAMPS, 1)[0].id);
  const lamp = THREE_LAMPS.find((l) => l.id === id);
  return (
    <div className="lamplight">
      <div className="lampTabs" role="group" aria-label="Choose a line">
        {THREE_LAMPS.map((l) => <button key={l.id} type="button" aria-pressed={l.id === id} onClick={() => setId(l.id)}>{l.title}</button>)}
      </div>
      <div className="lampPage" key={id}>
        <figure>
          <figcaption><BookOpen size={18} aria-hidden="true" /> What the book says</figcaption>
          <blockquote>{lamp.quote.split(" / ").map((part) => <span key={part}>{part}</span>)}</blockquote>
          <cite>{lamp.cite}</cite>
        </figure>
        <section><h3><Atom size={18} aria-hidden="true" /> As a scientist might think</h3><p>{lamp.science}</p></section>
        <section><h3><Building2 size={18} aria-hidden="true" /> In today's life</h3><p>{lamp.today}</p></section>
        <button type="button" className="btnPrimary" disabled={busy} onClick={() => onAsk(lamp.ask, { agent: lamp.agent })}>Ask {agentById(lamp.agent).name} about it</button>
      </div>
    </div>
  );
}

/** What this is for, and what a search engine is still better at. */
function Why() {
  return (
    <>
      <table className="why">
        <thead><tr><th scope="col">When you want to know</th><th scope="col">A web search gives you</th><th scope="col">Grantha gives you</th></tr></thead>
        <tbody>
          {WHY.map((w) => (
            <tr key={w.need}><th scope="row">{w.need}</th><td data-label="A web search">{w.search}</td><td data-label="Grantha">{w.here}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="whyFair">
        <b>Use a search engine instead</b> for temple timings, travel, news, or any book we don't hold. We can be wrong too, which is why the page is always one press away.
      </p>
    </>
  );
}

/** The evening sky, with the tales that look up at it. */
function Sky({ onOpen }) {
  const [lead, ...rest] = turn(UNIVERSE, 3);
  return (
    <section className="sky" data-reveal aria-label="The universe">
      <div className="skyText">
        <h2>Worlds without number</h2>
        <p>A queen finds a universe inside a small house. A king waits for one song and misses twenty-seven ages. Beside each tale, what astronomers have found.</p>
        <button type="button" className="quietBtn" onClick={() => onOpen({ discover: "universe" })}>All the stories of the sky</button>
      </div>
      <div className="skyCards">
        {[lead, ...rest].map((u) => (
          <button key={u.id} type="button" onClick={() => onOpen({ universe: u.id })}>
            <Picture id={u.image} small decorative />
            <span><b>{u.title}</b><span>{u.line}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * The start page. `onOpen(to)` opens a room: { entry | section } in the library, { persona },
 * { voices }, { science }, { place }, { legend }, { discover }, { universe }, { quiet }, { atma } or { aura }. `composer` is the question box.
 */
export default function Landing({ composer, busy, adLevel, sponsor, featured = [], onAsk, onOpen }) {
  const page = useRef(null);
  useReveal(page);
  const today = questionOfTheDay();

  return (
    <div className="landingWrap" ref={page}>
      <div className="hero">
        <img className="heroScene" src="/ramayana-bg.jpg" alt="" fetchpriority="high" />
        <div className="heroMark" aria-hidden="true">
          <Mandala />
          <Logo size={190} tile={false} />
        </div>
        <p className="landingEyebrow" lang="sa">ॐ श्री रामाय नमः</p>
        <h1 className="landingTitle" data-testid="landingGreeting">{SALUTATIONS[new Date().getDate() % SALUTATIONS.length]}</h1>
        <p className="landingSubtitle">
          Sit down and ask. Grantha listens, answers from the scriptures themselves, and shows you the page.
        </p>
        {composer}
        <div className="starters">
          {STARTERS.map((s) => (
            <button key={s.label} type="button" disabled={busy} onClick={() => onAsk(s.prompt)}>{s.label}</button>
          ))}
        </div>
      </div>

      <section className="dayQuestion" aria-label="Question of the day" data-reveal>
        <button type="button" className="dayArt" aria-label={`Read ${today.entry.title}`} onClick={() => onOpen({ entry: today.entry.id })}>
          {today.entry.image ? <img src={artUrl(today.entry.image)} alt={ART[today.entry.image].alt} /> : <Mandala />}
        </button>
        <div className="dayText">
          <p className="dayLabel">Today's question</p>
          <h2>{today.q}</h2>
          <div className="dayActions">
            <button type="button" className="btnPrimary" disabled={busy} onClick={() => onAsk(today.q, { agent: today.agent })}>
              Ask {agentById(today.agent).name}
            </button>
            <button type="button" className="quietBtn" onClick={() => onOpen({ entry: today.entry.id })}>Read the episode first</button>
          </div>
        </div>
      </section>

      <Section title="One line, three lamps">
        <ThreeLamps busy={busy} onAsk={onAsk} />
      </Section>

      <Section title="Stories for today" action={`All ${STORIES.length} stories`} onAction={() => onOpen({ discover: "all" })}>
        <div className="storyGrid">
          {storiesFor(5, featured).map((s, i) => <StoryCard key={s.id} story={s} large={i === 0} onClick={() => onOpen(s.open)} />)}
        </div>
      </Section>

      <Section title="The Ramayana, unrolled">
        <StoryScroll onOpen={onOpen} />
      </Section>

      <Section title="Why not just search the web?">
        <Why />
      </Section>

      <Section title="Places and their legends" action={`All ${LEGENDS.length} legends`} onAction={() => onOpen({ legend: null })}>
        <div className="placesGrid">
          <MapTeaser onClick={() => onOpen({ place: null })} />
          {turn(LEGENDS, 4).map((l) => <LegendCard key={l.id} legend={l} onClick={() => onOpen({ legend: l.id })} />)}
        </div>
      </Section>

      <Section title="Hear their side" action={`All ${PERSONAS.length} voices`} onAction={() => onOpen({ voices: true })}>
        <div className="landingGallery">
          {turn(PERSONAS, 4).map((p) => <PersonaCard key={p.id} persona={p} onClick={() => onOpen({ persona: p.id })} />)}
        </div>
      </Section>

      <Sky onOpen={onOpen} />

      <Section title="From the scholars" action="The whole shelf" onAction={() => onOpen({ discover: "scholars" })}>
        <ul className="scholars row">
          {turn(SCHOLARS, 3).map((b) => (
            <li key={b.id}>
              <h3><a href={b.url} target="_blank" rel="noreferrer">{b.title}</a></h3>
              <p className="scholarBy">{b.by}. {b.press}.</p>
              <p>{b.about}</p>
            </li>
          ))}
        </ul>
      </Section>

      <AdSlot slot="landing" level={adLevel} sponsor={sponsor} />

      <Section title="A quiet corner" action={`All ${QUIET.length} questions`} onAction={() => onOpen({ quiet: true })}>
        <div className="quietGrid">
          <ul className="quietAsks">
            {QUIET_GROUPS.map((g) => {
              const [q] = turn(QUIET.filter((x) => x.group === g.id), 1);
              return (
                <li key={g.id}>
                  <button type="button" onClick={() => onOpen({ quiet: q.id })}>
                    <small>{g.label}</small>
                    <b>{q.title}</b>
                    <span>{q.line}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="photoCard" onClick={() => onOpen({ atma: true })}>
            <Picture id="shankara" decorative />
            <span>
              <b>Who am I?</b>
              <span>Five answers you may believe about yourself, and what is left without them.</span>
            </span>
          </button>
          <button type="button" className="photoCard" onClick={() => onOpen({ aura: true })}>
            <Picture id="place:haridwar" decorative />
            <span>
              <b>Daily Aura Cleaning</b>
              <span>Ten or fifteen minutes of Sanskrit chanting, for a quiet home and a quiet mind.</span>
            </span>
          </button>
        </div>
      </Section>

      <footer className="landingEnd" data-reveal>
        <Mandala />
        <p lang="sa">धर्मो रक्षति रक्षितः</p>
        <p>Dharma protects those who protect it.</p>
        <p className="landingLinks">
          <button type="button" className="quietBtn" onClick={() => onOpen({ plans: true })}>Plans</button>
          <button type="button" className="quietBtn" onClick={() => onOpen({ contact: true })}>Contact</button>
          <a className="quietBtn" href="/privacy.html">Privacy</a>
          <a className="quietBtn" href="/terms.html">Terms</a>
        </p>
      </footer>
    </div>
  );
}
