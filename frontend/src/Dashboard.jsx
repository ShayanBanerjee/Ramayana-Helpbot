import React, { useEffect, useRef, useState } from "react";
import {
  Activity, ArrowLeft, Ban, BookHeart, Cable, Database as DatabaseIcon, Download, Gauge, IndianRupee, Layers, LifeBuoy, MessageSquareText, NotebookPen, Search, TicketPercent,
  SlidersHorizontal, ThumbsDown, ThumbsUp, Users, X,
} from "lucide-react";
import api from "./api";
import { displaySourceName } from "./sourceNames";
import Prose from "./Prose";
import useDismiss from "./useDismiss";
import { voiceById } from "./voices";
import { readAnswer } from "./answerText";
import { Columns, Pager, Ranking, Tile, Week, dayLabel, number, percent, when } from "./dashParts";
import { Audience, Discounts, Restrictions, Tiers } from "./DashPower";
import { Connections, Controls, Database, Diary, Finance, LiveStrip, People, Stories, Workflow } from "./DashPanels";

const PERIODS = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "A year"]];
const SHOW = [["all", "All sessions"], ["down", "Thumbs down"], ["up", "Thumbs up"], ["comments", "With comments"], ["distress", "Reader in distress"]];
const INTENTS = { ramayana: "About the texts", smalltalk: "Small talk", off_topic: "Off topic", blocked: "Blocked by moderation", distress: "Reader in distress", unknown: "Not recorded" };
const voiceName = (id) => voiceById(id)?.name || (id === "general" ? "Automatic" : id);

function Overview({ stats: s, onSearch }) {
  const { current: now, previous: before, guests, quotes, seconds } = s;
  const series = (by_day) => Object.entries(by_day).map(([day, value]) => ({ label: dayLabel(day), value }));
  const days = series(s.questions_by_day);
  const signups = series(s.signups_by_day);

  return (
    <>
      <div className="dashTiles">
        <Tile label="Questions" value={number(now.questions)} now={now.questions} before={before.questions} days={days} />
        <Tile label="Sessions" value={number(now.sessions)} now={now.sessions} before={before.sessions} days={series(s.sessions_by_day)} />
        <Tile label="Readers" value={number(now.readers)} now={now.readers} before={before.readers} days={series(s.readers_by_day)} />
        <Tile label="New accounts" value={number(now.signups)} now={now.signups} before={before.signups} days={signups} />
        <Tile label="Questions in a session" value={now.questions_per_session} now={now.questions_per_session} before={before.questions_per_session} />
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
      <Week title="When they ask, on your clock" counts={s.questions_by_week_hour} unit="questions" />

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
        <Ranking title="Books cited" rows={s.books} name={displaySourceName} />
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

function Transcript({ id, onBack, back }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.adminSession(id).then((res) => setData(res.data)).catch(() => setError(true));
  }, [id]);

  return (
    <div className="dashTranscript">
      <button type="button" className="libraryBack" onClick={onBack}><ArrowLeft size={16} /> {back}</button>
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
                <div className="msgBody">{m.role === "user" ? <p>{m.content}</p> : <Prose>{readAnswer(m.content).answer}</Prose>}</div>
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

function Sessions({ days, initialSearch, initialOpen, onLeave }) {
  const [show, setShow] = useState("all");
  const [typed, setTyped] = useState(initialSearch);
  const [q, setQ] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(initialOpen);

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

  if (open) return <Transcript id={open} onBack={() => (initialOpen ? onLeave() : setOpen(null))} back={initialOpen ? "Back to people" : "All sessions"} />;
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
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
    </>
  );
}

const GROUPS = [
  ["Readers", [["overview", "Overview", Gauge], ["people", "People", Users], ["sessions", "Sessions", MessageSquareText], ["restrictions", "Restrictions", Ban]]],
  ["Plans and money", [["tiers", "Tiers", Layers], ["discounts", "Discounts", TicketPercent], ["finance", "Finance", IndianRupee]]],
  ["The site", [["stories", "Stories", BookHeart], ["controls", "Controls", SlidersHorizontal]]],
  ["The machinery", [["workflow", "Workflow", Activity], ["database", "Database", DatabaseIcon], ["connections", "Connections", Cable], ["diary", "Diary", NotebookPen]]],
];
const WITH_PERIOD = ["overview", "people", "sessions", "workflow", "finance"];

/**
 * For superusers. App.jsx shows the way in only to them, and every route behind it checks again on
 * the server (@admin_required).
 */
export default function Dashboard({ onClose }) {
  const [tab, setTab] = useState("overview");
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [session, setSession] = useState(null); // opened from a person or a guest
  const [show, setShow] = useState("all");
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

  const openSession = (id) => {
    setSession(id);
    go("sessions");
  };

  return (
    <div className="dash" role="dialog" aria-modal="true" aria-label="Dashboard" tabIndex={-1} ref={panelRef}>
      <header className="dashHead">
        <h2>Dashboard</h2>
        <LiveStrip />
        {WITH_PERIOD.includes(tab) && (
          <div className="dashTools">
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
              {PERIODS.map(([n, label]) => <option key={n} value={n}>{label}</option>)}
            </select>
            {(tab === "overview" || tab === "sessions") && <a href={api.adminExportUrl(days)} download><Download size={15} /> Spreadsheet</a>}
          </div>
        )}
        <button className="shlokaCloseBtn" onClick={onClose} title="Close"><X size={18} /></button>
      </header>
      <div className="dashMain">
        <nav className="dashNav" aria-label="Dashboard sections">
          {GROUPS.map(([group, tabs]) => (
            <div key={group} role="group" aria-label={group}>
              <small aria-hidden="true">{group}</small>
              {tabs.map(([id, label, Icon]) => (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setSearch(""); setSession(null); go(id); }}><Icon size={18} /> {label}</button>
              ))}
            </div>
          ))}
        </nav>
        <div className="dashBody" ref={bodyRef}>
          <div className="dashInner" key={tab}>
            {tab === "overview" && error && <p className="authError">Could not load the statistics. Try again in a moment.</p>}
            {tab === "overview" && !stats && !error && <p className="dashEmpty">Counting…</p>}
            {tab === "overview" && stats && <Overview stats={stats} onSearch={(q) => { setSearch(q); go("sessions"); }} />}
            {tab === "sessions" && <Sessions key={`${search}${session}`} days={days} initialSearch={search} initialOpen={session} onLeave={() => { setSession(null); go("people"); }} />}
            {tab === "people" && (
              <>
                <Audience days={days} onSession={openSession} onShow={setShow} />
                <People show={show} onShow={setShow} onSession={openSession} />
              </>
            )}
            {tab === "restrictions" && <Restrictions />}
            {tab === "tiers" && <Tiers onDiscounts={() => go("discounts")} />}
            {tab === "discounts" && <Discounts />}
            {tab === "workflow" && <Workflow days={days} />}
            {tab === "finance" && <Finance days={days} onControls={() => go("controls")} />}
            {tab === "stories" && <Stories />}
            {tab === "controls" && <Controls />}
            {tab === "database" && <Database />}
            {tab === "connections" && <Connections />}
            {tab === "diary" && <Diary />}
          </div>
        </div>
      </div>
    </div>
  );
}
