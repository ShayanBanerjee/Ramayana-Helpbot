import React, { useEffect, useRef, useState } from "react";
import {
  Activity, ArrowLeft, ArrowRight, Ban, BookHeart, Cable, Check, CircleAlert, Database as DatabaseIcon, Download, Gauge, IndianRupee, Layers, LifeBuoy, MessageSquareText, NotebookPen, Quote, Search, ShieldCheck, TicketPercent,
  SlidersHorizontal, ThumbsDown, ThumbsUp, Users, X,
} from "lucide-react";
import api from "./api";
import { displaySourceName } from "./sourceNames";
import Prose from "./Prose";
import useDismiss from "./useDismiss";
import { voiceById } from "./voices";
import { readAnswer } from "./answerText";
import { Explorer, Pager, PickRanking, Rank, Ranking, Ring, Week, dayLabel, number, percent, useRank, when } from "./dashParts";
import { Admins, Audience, Discounts, Restrictions, Tiers } from "./DashPower";
import { Connections, Controls, Database, Diary, Finance, LiveStrip, People, Stories, Workflow } from "./DashPanels";

const PERIODS = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "A year"]];
const SHOW = [["all", "All sessions"], ["down", "Thumbs down"], ["up", "Thumbs up"], ["comments", "With comments"], ["distress", "Reader in distress"]];
const INTENTS = { ramayana: "About the texts", smalltalk: "Small talk", off_topic: "Off topic", blocked: "Blocked by moderation", distress: "Reader in distress", unknown: "Not recorded" };
const voiceName = (id) => voiceById(id)?.name || (id === "general" ? "Automatic" : id);

const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

/** The period in one sentence, for somebody with ten seconds. */
function Lead({ stats: { current: now, previous: before, days } }) {
  const change = before.questions ? now.questions / before.questions - 1 : null;
  const span = days === 365 ? "year" : `${days} days`;
  return (
    <p className="dashLead">
      {now.questions === 0 ? <>Nobody has asked anything in the last {span}.</> : <>In the last {span}, <b>{count(now.readers, "reader")}</b> asked <b>{count(now.questions, "question")}</b>.</>}
      <small>
        {change === null ? `There is nothing from the ${span} before to compare with.` : Math.abs(change) < 0.005 ? `The same as the ${span} before.` : `That is ${percent(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than the ${span} before.`}
        {now.signups > 0 && ` ${count(now.signups, "person", "people")} made an account.`}
      </small>
    </p>
  );
}

/** What a person should look at, most serious first. Each leads to where it can be looked at, if this admin may go there. */
function Needs({ stats: s, onGo }) {
  const { can } = useRank();
  const distress = s.intents.find((i) => i.name === "distress")?.count || 0;
  const list = [
    distress > 0 && { Icon: LifeBuoy, urgent: true, text: `${count(distress, "message")} from a reader in distress`, to: can("conversations") && ["sessions", "distress"] },
    s.failed > 0 && { Icon: CircleAlert, urgent: true, text: `${count(s.failed, "answer")} failed`, to: can("insights") && ["workflow"] },
    s.current.feedback_down > 0 && { Icon: ThumbsDown, text: `${count(s.current.feedback_down, "answer")} marked not helpful`, to: can("conversations") && ["sessions", "down"] },
    s.quotes.missing > 0 && { Icon: Quote, text: `${count(s.quotes.missing, "quotation")} not found word for word`, to: ["workflow"] },
  ].filter(Boolean);
  if (!list.length) return <div className="needs"><p><Check size={17} /> Nothing needs your attention.</p></div>;
  return (
    <ul className="needs" aria-label="Worth a look">
      {list.map(({ Icon, urgent, text, to }, i) => (
        <li key={text} className={urgent ? "urgent" : ""} style={{ "--i": i }}>
          {to ? <button type="button" onClick={() => onGo(...to)}><Icon size={17} /> {text} <ArrowRight size={15} /></button> : <p><Icon size={17} /> {text}</p>}
        </li>
      ))}
    </ul>
  );
}

function Overview({ stats: s, onSearch, onGo }) {
  const { can } = useRank();
  const { current: now, previous: before, guests, quotes, seconds } = s;
  const series = (by_day) => Object.entries(by_day).map(([day, value]) => ({ label: dayLabel(day), value }));
  const tried = s.answers + s.failed;
  const lists = [
    { title: "Books", rows: s.books, name: displaySourceName },
    { title: "Guides", rows: s.guides, name: voiceName },
    { title: "Characters", rows: s.voices, name: voiceName, empty: "Nobody has spoken with a character yet." },
    { title: "Questions", rows: s.intents, name: (i) => INTENTS[i] || i },
    { title: "Ways", rows: s.modes },
    { title: "Models", rows: s.models },
  ];

  return (
    <>
      <Lead stats={s} />
      <Needs stats={s} onGo={onGo} />

      <Explorer
        metrics={[
          { id: "questions", label: "Questions", unit: "questions", now: now.questions, before: before.questions, points: series(s.questions_by_day) },
          { id: "readers", label: "Readers", unit: "readers", now: now.readers, before: before.readers, points: series(s.readers_by_day) },
          { id: "sessions", label: "Sessions", unit: "sessions", now: now.sessions, before: before.sessions, points: series(s.sessions_by_day) },
          { id: "signups", label: "New accounts", unit: "accounts", now: now.signups, before: before.signups, points: series(s.signups_by_day) },
        ]}
      />

      <figure className="dashCard">
        <figcaption>How good the answers are</figcaption>
        <div className="rings">
          <Ring label="Found helpful" share={now.satisfaction} note={now.satisfaction == null ? "No feedback yet" : `${number(now.feedback_up)} up, ${number(now.feedback_down)} down`} />
          <Ring label="Quotations on the page" share={quotes.checked ? 1 - quotes.missing / quotes.checked : null} note={quotes.checked ? `${number(quotes.checked - quotes.missing)} of ${number(quotes.checked)} found word for word` : "None checked yet"} />
          <Ring label="Answers that arrived" share={tried ? s.answers / tried : null} note={tried ? `${number(s.failed)} of ${number(tried)} failed` : "None tried yet"} />
          <Ring label="Guests who joined" share={guests.total ? guests.signed_up / guests.total : null} note={`${number(guests.signed_up)} of ${count(guests.total, "guest")}`} />
        </div>
        <dl className="facts4">
          <div><dt>Typical answer time</dt><dd>{seconds.median == null ? "–" : `${Math.round(seconds.median)} s`}</dd></div>
          <div><dt>Slowest 1 in 20 take over</dt><dd>{seconds.p95 == null ? "–" : `${Math.round(seconds.p95)} s`}</dd></div>
          <div><dt>Questions in a session</dt><dd>{now.questions_per_session}</dd></div>
          <div><dt>Accounts in all</dt><dd>{number(s.users_total)}</dd></div>
        </dl>
      </figure>

      <div className="dashPair">
        <Week title="When they ask, on your clock" counts={s.questions_by_week_hour} unit="questions" />
        <Ranking
          title="From guest to member"
          rows={[["Guests who arrived", guests.total], ["Used every free question", guests.reached_limit], ["Made an account", guests.signed_up]].map(([name, n]) => ({ name, count: n }))}
          show={(n) => (guests.total && n !== guests.total ? `${number(n)} (${percent(n / guests.total)})` : number(n))}
        />
      </div>

      <div className={can("conversations") ? "dashPair" : ""}>
        <PickRanking title="What gets used" lists={lists} />
        {can("conversations") && (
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
        )}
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

function Sessions({ days, initialSearch, initialShow, initialOpen, onLeave }) {
  const [show, setShow] = useState(initialShow);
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

// Each with the power that opens it for an admin; null is a superuser's alone (src/permissions.py says the same).
const GROUPS = [
  ["Readers", [["overview", "Overview", Gauge, "insights"], ["people", "People", Users, "readers"], ["sessions", "Sessions", MessageSquareText, "conversations"], ["restrictions", "Restrictions", Ban, "readers"]]],
  ["Plans and money", [["tiers", "Tiers", Layers, null], ["discounts", "Discounts", TicketPercent, "offers"], ["finance", "Finance", IndianRupee, null]]],
  ["The site", [["stories", "Front page", BookHeart, "stories"], ["controls", "Controls", SlidersHorizontal, null], ["admins", "Admins", ShieldCheck, null]]],
  ["The machinery", [["workflow", "Workflow", Activity, "insights"], ["database", "Database", DatabaseIcon, null], ["connections", "Connections", Cable, null], ["diary", "Diary", NotebookPen, null]]],
];
const WITH_PERIOD = ["overview", "people", "sessions", "workflow", "finance"];

/**
 * For superusers, and for admins as far as their powers go. What is drawn here is a convenience: every route
 * behind it checks again on the server.
 */
export default function Dashboard({ user, onClose }) {
  const owner = user.role === "superuser";
  const rank = { owner, powers: user.powers };
  const groups = GROUPS.map(([group, tabs]) => [group, tabs.filter(([, , , power]) => owner || user.powers.includes(power))]).filter(([, tabs]) => tabs.length);
  const [tab, setTab] = useState(groups[0]?.[1][0][0]);
  const counted = owner || user.powers.includes("insights");
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [session, setSession] = useState(null); // opened from a person or a guest
  const [show, setShow] = useState("all");
  const [sessionShow, setSessionShow] = useState("all");
  const panelRef = useDismiss(onClose);
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!counted) return undefined;
    let current = true;
    setError(false);
    api
      .adminStats(days)
      .then((res) => current && setStats(res.data))
      .catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [days, counted]);

  const go = (next) => {
    setTab(next);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };

  const openSession = (id) => {
    setSession(id);
    go("sessions");
  };

  const open = (id, which = "all") => { setSearch(""); setSession(null); setSessionShow(which); go(id); };

  return (
    <Rank.Provider value={rank}>
    <div className="dash" role="dialog" aria-modal="true" aria-label="Dashboard" tabIndex={-1} ref={panelRef}>
      <header className="dashHead">
        <h2>Dashboard</h2>
        {!owner && <span className="tag">Admin</span>}
        <LiveStrip />
        {WITH_PERIOD.includes(tab) && (
          <div className="dashTools">
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
              {PERIODS.map(([n, label]) => <option key={n} value={n}>{label}</option>)}
            </select>
            {owner && (tab === "overview" || tab === "sessions") && <a href={api.adminExportUrl(days)} download><Download size={15} /> Spreadsheet</a>}
          </div>
        )}
        <button className="shlokaCloseBtn" onClick={onClose} title="Close"><X size={18} /></button>
      </header>
      <div className="dashMain">
        <nav className="dashNav" aria-label="Dashboard sections">
          {groups.map(([group, tabs]) => (
            <div key={group} role="group" aria-label={group}>
              <small aria-hidden="true">{group}</small>
              {tabs.map(([id, label, Icon]) => (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => open(id)}><Icon size={18} /> {label}</button>
              ))}
            </div>
          ))}
        </nav>
        <div className="dashBody" ref={bodyRef}>
          <div className="dashInner" key={tab}>
            {!tab && <p className="dashEmpty">You can add books, from the menu beside the conversation. Nothing on this page is part of that.</p>}
            {tab === "overview" && error && <p className="authError">Could not load the statistics. Try again in a moment.</p>}
            {tab === "overview" && !stats && !error && <p className="dashEmpty">Counting…</p>}
            {tab === "overview" && stats && <Overview stats={stats} onGo={open} onSearch={(q) => { open("sessions"); setSearch(q); }} />}
            {tab === "sessions" && <Sessions key={`${search}${session}${sessionShow}`} days={days} initialSearch={search} initialShow={sessionShow} initialOpen={session} onLeave={() => { setSession(null); go("people"); }} />}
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
            {tab === "admins" && <Admins />}
            {tab === "database" && <Database />}
            {tab === "connections" && <Connections />}
            {tab === "diary" && <Diary />}
          </div>
        </div>
      </div>
    </div>
    </Rank.Provider>
  );
}
