import React, { useEffect, useState } from "react";
import { Atom, BookMarked, Building2, ScrollText, ShieldAlert, ShieldCheck } from "lucide-react";
import AgentIcon from "./AgentIcon";
import AnswerActions from "./AnswerActions";
import Feedback from "./Feedback";
import Logo from "./Logo";
import Prose from "./Prose";
import { readAnswer } from "./answerText";
import { displaySourceName } from "./sourceNames";
import { voiceById } from "./voices";

// One question and its answer, laid out like a page of a book: the question is the title, the answer the
// text, the pages it came from stand on a shelf beneath, and what we only think is kept apart from both.

const when = (iso) => {
  // The server stores UTC and sends it without a zone, which JavaScript would read as local time.
  const time = iso ? new Date(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "Z") : new Date();
  const today = time.toDateString() === new Date().toDateString();
  return time.toLocaleString(undefined, { ...(!today && { day: "numeric", month: "short" }), hour: "2-digit", minute: "2-digit" });
};

/**
 * Reveals an answer that arrived all at once (small talk, a redirect, or a server that doesn't
 * stream) a few words at a time. Streamed answers and loaded history pass animate=false. The
 * effect must stay idempotent (schedule fresh, always clear on cleanup) rather than guard itself
 * with a "did this already start" ref: StrictMode's mount, cleanup, mount replay would clear the
 * first interval and the guard would stop a second, leaving the text at zero characters.
 */
function AnimatedMarkdown({ text, animate }) {
  const [visibleChars, setVisibleChars] = useState(animate ? 0 : text.length);
  const [done, setDone] = useState(!animate);

  useEffect(() => {
    if (!animate) return;
    setVisibleChars(0);
    setDone(false);
    // Reveal a few words per tick rather than one, so long answers don't
    // drag the "generating" feel out well past when a reader has already
    // caught up to the visible text.
    const WORDS_PER_TICK = 3;
    const tokens = text.split(/(\s+)/);
    let i = 0;
    let charCount = 0;
    const interval = setInterval(() => {
      if (i >= tokens.length) {
        clearInterval(interval);
        setDone(true);
        return;
      }
      for (let n = 0; n < WORDS_PER_TICK && i < tokens.length; n++) {
        charCount += tokens[i].length;
        i++;
      }
      setVisibleChars(charCount);
    }, 28);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, animate]);

  const skip = () => {
    if (!animate || done) return;
    setVisibleChars(text.length);
    setDone(true);
  };

  return (
    <div onClick={skip} title={animate && !done ? "Click to show the full answer" : undefined}>
      <Prose>{animate && !done ? text.slice(0, visibleChars) : text}</Prose>
    </div>
  );
}

/** The voices behind a council or Sabha answer, one at a time. */
function CouncilViews({ views }) {
  const [active, setActive] = useState(0);
  return (
    <div className="council">
      <div className="councilTabs">
        {views.map((v, i) => (
          <button
            key={v.agent}
            type="button"
            className={"councilTab" + (i === active ? " active" : "")}
            aria-pressed={i === active}
            onClick={() => setActive(i)}
          >
            <AgentIcon id={v.agent} size={15} />
            {voiceById(v.agent)?.name || v.agent}
          </button>
        ))}
      </div>
      <div className="councilView" key={active}>
        <p className="councilRole">{voiceById(views[active].agent)?.role}</p>
        <Prose>{views[active].view}</Prose>
      </div>
    </div>
  );
}

/** Whether the lines quoted in an answer were found, word for word, in the passages it was written from. */
function QuoteCheck({ quotes }) {
  if (!quotes?.checked) return null;
  const missing = quotes.missing || [];
  if (!missing.length) {
    return (
      <p className="quoteCheck ok">
        <ShieldCheck size={14} />
        {quotes.checked === 1 ? "The quotation was" : `${quotes.checked === 2 ? "Both" : `All ${quotes.checked}`} quotations were`} found in the source passages
      </p>
    );
  }
  return (
    <details className="quoteCheck warn">
      <summary>
        <ShieldAlert size={14} />
        {missing.length} of {quotes.checked} {quotes.checked === 1 ? "quotation" : "quotations"} not found word for word
      </summary>
      <p>Treat this wording as a paraphrase, and check the cited pages:</p>
      <ul>{missing.map((q) => <li key={q}>{q}</li>)}</ul>
    </details>
  );
}

const LENS = {
  science: { title: "As a scientist might think", Icon: Atom },
  today: { title: "In today's life", Icon: Building2 },
};

/** Two ways of thinking beside the answer. Set apart, because nothing in them comes from the books. */
export function Lenses({ lenses, children }) {
  if (!lenses.length) return null;
  return (
    <aside className="lenses" aria-label="Two ways of thinking about it">
      {lenses.map((lens) => {
        const { title, Icon } = LENS[lens.id];
        return (
          <section key={lens.id} className={"lens " + lens.id}>
            <h3><Icon size={18} aria-hidden="true" /> {title}</h3>
            <Prose>{lens.text}</Prose>
            {children?.(lens.id)}
          </section>
        );
      })}
      <p className="lensNote">These two are ways of thinking, and ours. Only the answer above comes from the books.</p>
    </aside>
  );
}

/** The books an answer was written from, as they would stand on a shelf. Each page opens. */
function Shelf({ sources, onLeaf }) {
  const books = new Map();
  sources.forEach((s, at) => books.set(s.source_file, [...(books.get(s.source_file) || []), { ...s, at }]));
  return (
    <section className="shelf">
      <header>
        <h3>The pages behind this answer</h3>
        <button type="button" className="openPothi" onClick={() => onLeaf(0)}><ScrollText size={16} /> Open the manuscript</button>
      </header>
      <ul>
        {[...books].map(([file, pages]) => (
          <li key={file}>
            <b>{displaySourceName(file)}</b>
            <span>
              {pages.map((p) => (
                <button
                  key={p.at} type="button" className={p.relevance === 1 ? "key" : ""} onClick={() => onLeaf(p.at)}
                  aria-label={`${displaySourceName(file)}, page ${p.page ?? "unknown"}. Read this passage`}
                  title={p.relevance === 1 ? "A key passage, chosen by hand for this question" : typeof p.relevance === "number" ? `${Math.round(p.relevance * 100)}% match` : undefined}
                >
                  {p.page == null ? "page unknown" : `p. ${p.page}`}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The model is asked for its three questions in this order (USER_PROMPT_TEMPLATE in prompts.py).
const DOORS = ["Go deeper", "From another side", "Into your own life"];

function Doors({ questions, labelled, busy, onAsk }) {
  return (
    <section className="doors">
      <h3>You might also ask</h3>
      <div>
        {questions.map((q, i) => (
          <button key={q} type="button" disabled={busy} onClick={() => onAsk(q)}>
            {labelled && <small>{DOORS[i]}</small>}
            <span>{q}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function Question({ message }) {
  return (
    <header className={"asked" + (message.content.length > 150 ? " long" : "")}>
      <p>You asked <time>{when(message.ts)}</time></p>
      <h2>{message.content}</h2>
    </header>
  );
}

export function Answer({ message: m, asked, busy, onAsk, onLeaf, onOwn }) {
  const { answer, lenses, followUps } = readAnswer(m.content);
  const council = m.meta?.council;
  const voice = voiceById(m.meta?.persona || m.meta?.agent);
  const sources = Array.isArray(m.sources) ? m.sources : [];
  const books = new Set(sources.map((s) => s.source_file)).size;
  const name = council ? (council.length > 3 ? "Full Sabha" : "Council of three") : voice?.id === "ishvara" ? "The divine voice, as scripture gives it" : voice?.name || "Grantha";
  // The page is set as a page only when it is one: not for a greeting or a line about the connection.
  const whole = sources.length > 0;
  return (
    <article className={"leaf" + (whole ? " whole" : "") + (m.animate ? " fresh" : "")}>
      <header className="leafHead">
        <span className="leafSeal">{council || voice ? <AgentIcon id={council ? (council.length > 3 ? "sabha" : "council") : voice.id} size={20} /> : <Logo size={40} />}</span>
        <span className="leafWho">
          <b>{name}</b>
          {!council && voice?.role && voice.id !== "ishvara" && <small>{voice.role}</small>}
        </span>
        {whole && (
          <span className="groundedBadge" title="This answer is drawn from the pages listed below it">
            <BookMarked size={15} /> {sources.length} {sources.length === 1 ? "page" : "pages"} of {books} {books === 1 ? "book" : "books"}
          </span>
        )}
      </header>

      {council?.length > 0 && <CouncilViews views={council} />}

      <div className="msgBody"><AnimatedMarkdown text={answer} animate={m.animate} /></div>

      <QuoteCheck quotes={m.meta?.quotes} />
      {m.meta?.science?.length > 0 && (
        <p className="scienceLinks">
          <Atom size={14} /> Research mentioned:{" "}
          {m.meta.science.map((n) => <a key={n.id} href={n.url} target="_blank" rel="noreferrer">{n.source}</a>)}
        </p>
      )}

      <Lenses lenses={lenses}>
        {(id) =>
          id === "science" ? (
            asked && m.meta?.agent !== "vijnana" && (
              <button type="button" className="quietBtn" disabled={busy} onClick={() => onAsk(`What would a scientist make of this, and what is really known? ${asked}`.slice(0, 1000), { agent: "vijnana" })}>
                Ask what is really known
              </button>
            )
          ) : (
            <button type="button" className="quietBtn" disabled={busy} onClick={onOwn}>Bring my own story</button>
          )
        }
      </Lenses>

      {followUps.length > 0 && (
        <Doors questions={followUps} labelled={!council && followUps.length === 3} busy={busy} onAsk={(q) => onAsk(q, m.meta?.persona ? { persona: m.meta.persona } : {})} />
      )}
      {whole && <Shelf sources={sources} onLeaf={onLeaf} />}

      {m.id && (
        <footer className="answerFoot">
          <Feedback messageId={m.id} initial={m.feedback} />
          <AnswerActions message={m} text={answer} question={asked} />
        </footer>
      )}
    </article>
  );
}
