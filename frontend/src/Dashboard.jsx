import React, { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Download, LifeBuoy, MessageSquareText, Search, ThumbsDown, ThumbsUp, X } from "lucide-react";
import api from "./api";
import Prose from "./Prose";
import useDismiss from "./useDismiss";
import { voiceById } from "./voices";
import { splitFollowUps } from "./answerText";

const PERIODS = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "A year"]];
const SHOW = [["all", "All sessions"], ["down", "Thumbs down"], ["up", "Thumbs up"], ["comments", "With comments"], ["distress", "Reader in distress"]];
const INTENTS = { ramayana: "About the texts", smalltalk: "Small talk", off_topic: "Off topic", blocked: "Blocked by moderation", distress: "Reader in distress", unknown: "Not recorded" };
const AD_LEVELS = [
  { level: 0, label: "No ads", blurb: "Nothing rendered anywhere." },
  { level: 1, label: "Some ads", blurb: "One passive banner, in the sidebar only." },
  { level: 2, label: "More ads", blurb: "A banner in the sidebar and on the landing page. Never a popup." },
];

const number = (n) => (n ?? 0).toLocaleString();
const percent = (x) => (x == null ? "–" : `${Math.round(x * 100)}%`);
const utc = (iso) => new Date(iso + "Z"); // the server sends UTC without a zone
const when = (iso) => utc(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayLabel = (day) => new Date(day + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
const voiceName = (id) => voiceById(id)?.name || id;
const bookName = (file) => file.replace(/\.pdf$/, "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function Tile({ label, value, now, before, note }) {
  const change = before ? (now - before) / before : null;
  return (
    <div className="dashTile">
      <span>{label}</span>
      <b>{value}</b>
      {change !== null && Math.abs(change) >= 0.005 ? (
        <small>
          {change > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          {percent(Math.abs(change))} {change > 0 ? "more" : "less"} than the period before
        </small>
      ) : (
        <small>{note || (before === undefined ? "" : before ? "Same as the period before" : "Nothing in the period before")}</small>
      )}
    </div>
  );
}

/** One series over time: thin columns, a tooltip on each, and the numbers as a table. */
function Columns({ title, points, unit }) {
  const [at, setAt] = useState(null);
  const top = Math.max(1, ...points.map((p) => p.value));
  const every = Math.ceil(points.length / 6);
  return (
    <figure className="dashCard dashColumns">
      <figcaption>{title}</figcaption>
      <div className="dashPlot" onMouseLeave={() => setAt(null)}>
        <span className="dashMax">{number(top)}</span>
        {points.map((p, i) => (
          <div key={p.label} className={"dashCol" + (i === at ? " on" : "")} onMouseEnter={() => setAt(i)}>
            {p.value > 0 && <i style={{ height: `${(p.value / top) * 100}%` }} />}
          </div>
        ))}
        {at !== null && (
          <div className="dashTip" style={{ left: `${((at + 0.5) / points.length) * 100}%` }} data-side={at > points.length / 2 ? "left" : "right"}>
            <b>{number(points[at].value)}</b> {unit}
            <span>{points[at].label}</span>
          </div>
        )}
      </div>
      <div className="dashAxis" aria-hidden="true">
        {points.map((p, i) => i % every === 0 && <span key={p.label} style={{ left: `${((i + 0.5) / points.length) * 100}%` }}>{p.label}</span>)}
      </div>
      <details className="dashTable">
        <summary>Show as a table</summary>
        <table>
          <tbody>
            {points.filter((p) => p.value > 0).map((p) => <tr key={p.label}><th>{p.label}</th><td>{number(p.value)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A ranking. Every bar carries its name and number, so it is its own table. */
function Ranking({ title, rows, name = (x) => x, empty = "Nothing yet in this period." }) {
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <figure className="dashCard">
      <figcaption>{title}</figcaption>
      {rows.length === 0 && <p className="dashEmpty">{empty}</p>}
      <ol className="dashRank">
        {rows.map((r) => (
          <li key={r.name}>
            <span>{name(r.name)}</span>
            <b>{number(r.count)}</b>
            <i style={{ width: `${(r.count / top) * 100}%` }} />
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Overview({ stats: s, onSearch }) {
  const { current: now, previous: before, guests, quotes, seconds } = s;
  const days = Object.entries(s.questions_by_day).map(([day, value]) => ({ label: dayLabel(day), value }));
  const signups = Object.entries(s.signups_by_day).map(([day, value]) => ({ label: dayLabel(day), value }));
  // The server counts by UTC hour; show the viewer's own clock.
  const shift = Math.round(-new Date().getTimezoneOffset() / 60);
  const hours = Array.from({ length: 24 }, (_, h) => ({ label: `${String(h).padStart(2, "0")}:00`, value: s.questions_by_hour[(h - shift + 48) % 24] }));

  return (
    <>
      <div className="dashTiles">
        <Tile label="Questions" value={number(now.questions)} now={now.questions} before={before.questions} />
        <Tile label="Sessions" value={number(now.sessions)} now={now.sessions} before={before.sessions} />
        <Tile label="Readers" value={number(now.readers)} now={now.readers} before={before.readers} />
        <Tile label="Questions in a session" value={now.questions_per_session} now={now.questions_per_session} before={before.questions_per_session} />
        <Tile label="New accounts" value={number(now.signups)} now={now.signups} before={before.signups} />
        <Tile
          label="Found helpful"
          value={percent(now.satisfaction)}
          note={now.satisfaction == null ? "No feedback yet" : `${number(now.feedback_up)} up, ${number(now.feedback_down)} down`}
        />
        <Tile
          label="Typical answer time"
          value={seconds.median == null ? "–" : `${Math.round(seconds.median)} s`}
          note={seconds.p95 == null ? "Timed from this release on" : `1 in 20 takes over ${Math.round(seconds.p95)} s`}
        />
        <Tile
          label="Quotations found on the page"
          value={quotes.checked ? percent(1 - quotes.missing / quotes.checked) : "–"}
          note={`${number(quotes.checked)} checked, ${number(quotes.missing)} not found`}
        />
      </div>

      <Columns title="Questions a day" points={days} unit="questions" />
      <div className="dashPair">
        <Columns title="Questions by hour, on your clock" points={hours} unit="questions" />
        <Columns title="New accounts a day" points={signups} unit="accounts" />
      </div>

      <div className="dashPair">
        <figure className="dashCard">
          <figcaption>Asked most often</figcaption>
          {s.top_questions.length === 0 && <p className="dashEmpty">No questions yet in this period.</p>}
          <ol className="dashQuestions">
            {s.top_questions.map((q) => (
              <li key={q.question}>
                <button type="button" onClick={() => onSearch(q.question)} title="Find the sessions">{q.question}</button>
                <b>{q.count}×</b>
              </li>
            ))}
          </ol>
        </figure>
        <figure className="dashCard">
          <figcaption>Guests becoming members</figcaption>
          <ol className="dashRank">
            {[["Guests who arrived", guests.total], ["Used every free question", guests.reached_limit], ["Made an account", guests.signed_up]].map(([label, n]) => (
              <li key={label}>
                <span>{label}</span>
                <b>{number(n)}{guests.total > 0 && label !== "Guests who arrived" && ` (${percent(n / guests.total)})`}</b>
                <i style={{ width: `${guests.total ? (n / guests.total) * 100 : 0}%` }} />
              </li>
            ))}
          </ol>
          <dl className="dashFacts">
            <div><dt>Accounts in all</dt><dd>{number(s.users_total)}</dd></div>
            <div><dt>Questions without an answer</dt><dd>{number(s.unanswered)}</dd></div>
            <div><dt>Model tokens used</dt><dd>{number(s.tokens)}</dd></div>
          </dl>
        </figure>
      </div>

      <div className="dashTrio">
        <Ranking title="Guides who answered" rows={s.guides} name={voiceName} />
        <Ranking title="Characters spoken with" rows={s.voices} name={voiceName} empty="Nobody has spoken with a character yet." />
        <Ranking title="Books cited" rows={s.books} name={bookName} />
        <Ranking title="Kinds of question" rows={s.intents} name={(i) => INTENTS[i] || i} />
        <Ranking title="Ways of answering" rows={s.modes} />
        <Ranking title="Models used" rows={s.models} />
      </div>
    </>
  );
}

const Marks = ({ s }) => (
  <span className="dashMarks">
    {s.distress && <span className="warn"><LifeBuoy size={14} /> In distress</span>}
    {s.up > 0 && <span><ThumbsUp size={14} /> {s.up}</span>}
    {s.down > 0 && <span><ThumbsDown size={14} /> {s.down}</span>}
    {s.comments > 0 && <span><MessageSquareText size={14} /> {s.comments}</span>}
  </span>
);

function Transcript({ id, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.adminSession(id).then((res) => setData(res.data)).catch(() => setError(true));
  }, [id]);

  return (
    <div className="dashTranscript">
      <button type="button" className="libraryBack" onClick={onBack}><ArrowLeft size={16} /> All sessions</button>
      {error && <p className="authError">Could not load this session. It may have been deleted.</p>}
      {data && (
        <>
          <h3>{data.reader.name}{data.reader.email && <small> {data.reader.email}</small>}</h3>
          <ol>
            {data.messages.map((m) => (
              <li key={m.id} className={m.role}>
                <p className="dashWho">
                  {m.role === "user" ? "Asked" : `Answered${m.meta?.persona || m.meta?.agent ? ` by ${voiceName(m.meta.persona || m.meta.agent)}` : m.meta?.council ? " by a council" : ""}`}
                  <span>{when(m.ts)}{m.meta?.seconds != null && `, in ${Math.round(m.meta.seconds)} s`}</span>
                </p>
                <div className="msgBody">{m.role === "user" ? <p>{m.content}</p> : <Prose>{splitFollowUps(m.content).answer}</Prose>}</div>
                {m.feedback && (
                  <p className="dashFeedback">
                    {m.feedback.rating === "up" ? <ThumbsUp size={15} /> : <ThumbsDown size={15} />}
                    {m.feedback.rating === "up" ? "Helpful" : "Not helpful"}
                    {m.feedback.comment && <q>{m.feedback.comment}</q>}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function Sessions({ days, initialSearch }) {
  const [show, setShow] = useState("all");
  const [typed, setTyped] = useState(initialSearch);
  const [q, setQ] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => setPage(1), [days]);
  useEffect(() => {
    let current = true; // a slow reply to an old filter must not replace a newer one
    setError(false);
    api
      .adminSessions({ days, show, q, page })
      .then((res) => current && setData(res.data))
      .catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [days, show, q, page]);

  if (open) return <Transcript id={open} onBack={() => setOpen(null)} />;
  return (
    <>
      <div className="dashFilters">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQ(typed);
            setPage(1);
          }}
        >
          <Search size={16} />
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Words in a question or answer" aria-label="Search sessions" />
        </form>
        <select value={show} aria-label="Which sessions" onChange={(e) => { setShow(e.target.value); setPage(1); }}>
          {SHOW.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {data && <span>{number(data.total)} {data.total === 1 ? "session" : "sessions"}</span>}
      </div>
      {error && <p className="authError">Could not load the sessions. Try again.</p>}
      {data?.sessions.length === 0 && <p className="dashEmpty">No sessions match. Try a longer period or fewer words.</p>}
      <ul className="dashSessions">
        {data?.sessions.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => setOpen(s.id)}>
              <b>{s.first_question}</b>
              <span>{s.reader.name} · {when(s.started)} · {s.questions} {s.questions === 1 ? "question" : "questions"}</span>
              <Marks s={s} />
            </button>
          </li>
        ))}
      </ul>
      {data?.pages > 1 && (
        <div className="dashPager">
          <button type="button" className="quietBtn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
          <span>Page {data.page} of {data.pages}</span>
          <button type="button" className="quietBtn" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older</button>
        </div>
      )}
    </>
  );
}

function Settings({ adLevel, onAdLevelChange }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const choose = async (level) => {
    if (level === adLevel || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.setAdLevel(level);
      onAdLevelChange(level);
    } catch {
      setError("Could not update the ad level. Try again.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="dashCard">
      <figcaption>Advertisements</figcaption>
      {error && <p className="authError">{error}</p>}
      <div className="adminAdLevels">
        {AD_LEVELS.map((l) => (
          <button key={l.level} type="button" className={"adminAdLevelBtn" + (adLevel === l.level ? " active" : "")} aria-pressed={adLevel === l.level} onClick={() => choose(l.level)} disabled={saving}>
            <span>{l.label}</span>
            <small>{l.blurb}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * For superusers. App.jsx shows the way in only to them, and every route behind it checks again on
 * the server (@admin_required).
 */
export default function Dashboard({ onClose, adLevel, onAdLevelChange }) {
  const [tab, setTab] = useState("overview");
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const panelRef = useDismiss(onClose);
  const bodyRef = useRef(null);

  useEffect(() => {
    let current = true;
    setError(false);
    api
      .adminStats(days)
      .then((res) => current && setStats(res.data))
      .catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [days]);

  const go = (next) => {
    setTab(next);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };

  return (
    <div className="dash" role="dialog" aria-modal="true" aria-label="Dashboard" tabIndex={-1} ref={panelRef}>
      <header className="dashHead">
        <h2>Dashboard</h2>
        <nav>
          {[["overview", "Overview"], ["sessions", "Sessions"], ["settings", "Settings"]].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => {
                setSearch("");
                go(id);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        {tab !== "settings" && (
          <div className="dashTools">
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
              {PERIODS.map(([n, label]) => <option key={n} value={n}>{label}</option>)}
            </select>
            <a href={api.adminExportUrl(days)} download><Download size={15} /> Spreadsheet</a>
          </div>
        )}
        <button className="shlokaCloseBtn" onClick={onClose} title="Close"><X size={18} /></button>
      </header>
      <div className="dashBody" ref={bodyRef}>
        <div className="dashInner">
          {tab === "overview" && error && <p className="authError">Could not load the statistics. Try again in a moment.</p>}
          {tab === "overview" && !stats && !error && <p className="dashEmpty">Counting…</p>}
          {tab === "overview" && stats && <Overview stats={stats} onSearch={(q) => { setSearch(q); go("sessions"); }} />}
          {tab === "sessions" && <Sessions key={search} days={days} initialSearch={search} />}
          {tab === "settings" && <Settings adLevel={adLevel} onAdLevelChange={onAdLevelChange} />}
        </div>
      </div>
    </div>
  );
}
