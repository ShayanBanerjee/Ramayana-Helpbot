import React, { useEffect, useState } from "react";
import { ArrowRight, Check, CircleAlert, Copy, Download, ExternalLink, Pin, Search } from "lucide-react";
import api from "./api";
import problem from "./problem";
import { Switch } from "./Settings";
import { StoryCard } from "./cards";
import { KINDS, STORIES, storiesFor } from "./stories";
import { voiceById } from "./voices";
import { PersonDetail } from "./DashPower";
import { Columns, Count, Pager, Ranking, Tile, Waiting, dayLabel, number, percent, rupees, size, useLoad, useRank, when } from "./dashParts";

// The superuser's rooms besides Overview and Sessions. Each loads its own data when it is opened.

/** What is happening at this moment, in one line. Rests while the tab is hidden. */
export function LiveStrip() {
  const { data, error, reload } = useLoad(() => api.adminLive(), []);
  useEffect(() => {
    const tick = setInterval(() => !document.hidden && reload(), 6000);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (error) return <span className="liveStrip off"><i /> Not connected</span>;
  if (!data) return null;
  return (
    <span className={"liveStrip" + (data.writing ? " busy" : "")}>
      <i /> <b><Count value={data.writing} /></b> being written, <b><Count value={data.readers} /></b> {data.readers === 1 ? "reader" : "readers"} in 15 minutes
    </span>
  );
}

export function useTask() {
  const [state, setState] = useState({ busy: false, ok: "", bad: "" });
  const run = async (work) => {
    setState({ busy: true, ok: "", bad: "" });
    try {
      const said = await work();
      setState({ busy: false, ok: typeof said === "string" ? said : "", bad: "" });
      return true;
    } catch (error) {
      setState({ busy: false, ok: "", bad: problem(error) });
      return false;
    }
  };
  const note = (state.ok || state.bad) && <p className={state.bad ? "authError" : "settingOk"} role="status">{state.bad || state.ok}</p>;
  return [run, note, state.busy];
}

function CopyText({ text }) {
  const [done, setDone] = useState(false);
  return (
    <span className="copyText">
      <code>{text}</code>
      <button type="button" title={done ? "Copied" : "Copy"} onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true)).catch(() => {})}>
        {done ? <Check size={15} /> : <Copy size={15} />}
      </button>
    </span>
  );
}

// ---------- people ----------

const SHOW = [["all", "Everyone"], ["active", "Here this week"], ["member", "Members"], ["pro", "Pro readers"], ["restricted", "Paused from asking"], ["closed", "Closed accounts"]];

function Person({ person, onChange, onSession }) {
  const [run, note, busy] = useTask();
  const [days, setDays] = useState("30");
  const [pause, setPause] = useState("7");
  const [credits, setCredits] = useState(person.credit_limit ?? "");
  const [link, setLink] = useState("");
  const [typed, setTyped] = useState(null);
  const { owner } = useRank();
  const above = !owner && person.is_admin; // an admin has no say over another
  const most = owner ? 3660 : 31;
  const act = (change, said) => run(async () => {
    const res = await api.adminChangePerson(person.id, change);
    if (res.data.link) setLink(res.data.link);
    await onChange();
    return said;
  });

  return (
    <div className="person">
      <dl className="dashFacts">
        <div><dt>Joined</dt><dd>{person.joined ? when(person.joined) : "–"}</dd></div>
        <div><dt>Last here</dt><dd>{person.last_seen ? when(person.last_seen) : "–"}</dd></div>
        <div><dt>Signs in with</dt><dd>{[...(person.has_password ? ["password"] : []), ...person.identities].join(", ")}</dd></div>
        <div><dt>Credits used</dt><dd>{number(person.usage.used)} of {person.usage.unlimited ? "no limit" : number(person.usage.limit)} {person.usage.period === "month" ? "this month" : "today"}</dd></div>
        {person.pro_until && <div><dt>Pro until</dt><dd>{when(person.pro_until)}</dd></div>}
      </dl>
      {person.managed_in_env ? <p className="dashEmpty">This account comes from backend/.env, so it is changed there.</p> : above ? <p className="dashEmpty">This is an admin. Only a superuser can change their account.</p> : (
        <div className="personActions">
          <form onSubmit={(e) => { e.preventDefault(); act({ action: "grant", days: Number(days) }, `Pro for ${days} more days.`); }}>
            <label>Give Pro for <input type="number" min="1" max={most} value={days} onChange={(e) => setDays(e.target.value)} /> days</label>
            <button type="submit" className="quietBtn" disabled={busy}>Give</button>
          </form>
          {owner && person.plan === "pro" && <button type="button" className="quietBtn" disabled={busy} onClick={() => act({ action: "revoke" }, "Pro ended.")}>End Pro</button>}
          {owner && <form onSubmit={(e) => { e.preventDefault(); act({ action: "credits", limit: credits === "" ? null : Number(credits) }, credits === "" ? "Back to what the plan gives." : `Their own allowance: ${credits} credits.`); }}>
            <label>Their own credits <input type="number" min="1" max="100000" placeholder={person.credit_limit ? "" : String(person.usage.limit)} value={credits} onChange={(e) => setCredits(e.target.value)} /> a {person.usage.period}</label>
            <button type="submit" className="quietBtn" disabled={busy}>Set</button>
          </form>}
          {person.role !== "superuser" && (person.restricted_until
            ? <button type="button" className="quietBtn" disabled={busy} onClick={() => act({ action: "unrestrict" }, "They can ask again.")}>Let them ask again</button>
            : (
              <form onSubmit={(e) => { e.preventDefault(); act({ action: "restrict", days: Number(pause) }, `They can read, and ask again in ${pause} days.`); }}>
                <label>Stop them asking for <input type="number" min="1" max={most} value={pause} onChange={(e) => setPause(e.target.value)} /> days</label>
                <button type="submit" className="quietBtn" disabled={busy}>Stop</button>
              </form>
            ))}
          <button type="button" className="quietBtn" disabled={busy} onClick={() => act({ action: "sign_out" }, "Signed out on every device.")}>Sign out everywhere</button>
          {owner && !person.is_admin && <button type="button" className="quietBtn" disabled={busy} onClick={() => act({ action: "reset_link" })}>Make a reset link</button>}
          {owner && <button type="button" className="quietBtn" disabled={busy} onClick={() => act({ action: person.closed ? "reopen" : "close" }, person.closed ? "Open again." : "Closed. They can't sign in.")}>
            {person.closed ? "Reopen account" : "Close account"}
          </button>}
          {owner && <button type="button" className="quietBtn danger" onClick={() => setTyped(typed === null ? "" : null)}>{typed === null ? "Delete…" : "Don't delete"}</button>}
        </div>
      )}
      <PersonDetail id={person.id} onSession={onSession} onChange={onChange} />
      {link && <p>Send them this yourself. It works once, for 24 hours. <CopyText text={link} /></p>}
      {typed !== null && (
        <form className="personDelete" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.adminDeletePerson(person.id, typed); await onChange(); }); }}>
          <label>This deletes everything they wrote and can't be undone. Type {person.email} to confirm.
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
          <button type="submit" className="btnPrimary danger" disabled={busy || typed !== person.email}>Delete this account</button>
        </form>
      )}
      {note}
    </div>
  );
}

const TOGETHER = [["grant", "Give Pro"], ["revoke", "End Pro"], ["restrict", "Stop asking"], ["unrestrict", "Let ask again"], ["sign_out", "Sign out everywhere"], ["close", "Close"], ["reopen", "Reopen"]];
const READER_CARE = ["grant", "restrict", "unrestrict", "sign_out"]; // what an admin may do (src/admin.py)

/** One thing done to everybody ticked. */
function Together({ ids, onDone }) {
  const [action, setAction] = useState("grant");
  const [days, setDays] = useState("30");
  const [run, note, busy] = useTask();
  const { owner } = useRank();
  const timed = action === "grant" || action === "restrict";
  return (
    <form className="together" onSubmit={(e) => {
      e.preventDefault();
      run(async () => {
        const { data } = await api.adminChangePeople({ ids, action, ...(timed && { days: Number(days) }) });
        await onDone();
        return `Done for ${data.done}.${data.skipped ? ` ${data.skipped} passed over, being yours or an admin's.` : ""}`;
      });
    }}>
      <b>{ids.length} chosen</b>
      <select value={action} aria-label="What to do" onChange={(e) => setAction(e.target.value)}>{TOGETHER.filter(([id]) => owner || READER_CARE.includes(id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      {timed && <label>for <input type="number" min="1" max={owner ? 3660 : 31} value={days} onChange={(e) => setDays(e.target.value)} /> days</label>}
      <button type="submit" className="btnPrimary" disabled={busy || !ids.length}>Do it</button>
      {note}
    </form>
  );
}

export function People({ show = "all", onShow = () => {}, onSession = () => {} }) {
  const [chosen, setChosen] = useState([]);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const { data, error, reload } = useLoad(() => api.adminPeople({ q, show, page }), [q, show, page]);
  useEffect(() => { setPage(1); setChosen([]); }, [show, q]);
  const [touched, setTouched] = useState(false); // so that its last word stays after the ticks are cleared
  const tick = (id) => { setTouched(true); setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]); };
  return (
    <>
      <div className="dashFilters">
        <form onSubmit={(e) => { e.preventDefault(); setQ(typed); setPage(1); }}>
          <Search size={16} />
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Name or email" aria-label="Search people" />
        </form>
        <select value={show} aria-label="Which people" onChange={(e) => onShow(e.target.value)}>
          {SHOW.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {data && <span>{number(data.total)} {data.total === 1 ? "account" : "accounts"}</span>}
      </div>
      {!data && <Waiting error={error} />}
      {data?.people.length === 0 && <p className="dashEmpty">Nobody matches.</p>}
      {touched && <Together ids={chosen} onDone={async () => { await reload(); setChosen([]); }} />}
      <ul className="dashSessions ticked">
        {data?.people.map((p) => (
          <li key={p.id}>
            <input type="checkbox" aria-label={`Choose ${p.name}`} checked={chosen.includes(p.id)} onChange={() => tick(p.id)} />
            <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
              <b>{p.name}</b>
              <span>{p.email} · {number(p.questions)} {p.questions === 1 ? "question" : "questions"}</span>
              <span className="dashMarks">
                {p.is_admin && <span>{p.role === "superuser" ? "Superuser" : "Admin"}</span>}
                {p.plan === "pro" && <span>Pro</span>}
                {p.credit_limit && <span>{number(p.credit_limit)} credits</span>}
                {p.restricted_until && <span className="warn">Can't ask</span>}
                {p.closed && <span className="warn">Closed</span>}
              </span>
            </button>
            {open === p.id && <Person person={p} onChange={reload} onSession={onSession} />}
          </li>
        ))}
      </ul>
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
    </>
  );
}

// ---------- workflow ----------

const STEP = {
  listen: ["Listens", "Safety check, topic, and what a follow-up refers to"],
  read: ["Reads", "Searches 26 books and ranks the passages"],
  write: ["Writes", "The model answers from those passages only"],
};
const seconds = (n) => (n == null ? "–" : `${n < 10 ? n.toFixed(1) : Math.round(n)} s`);

export function Workflow({ days }) {
  const { data, error } = useLoad(() => api.adminWorkflow(days), [days]);
  if (!data) return <Waiting error={error} />;
  const { live } = data;
  const stage = Object.fromEntries(data.stages.map((s) => [s.stage, s]));
  const tried = data.answers + data.failed;
  return (
    <>
      <figure className="dashCard">
        <figcaption>How an answer is made</figcaption>
        <ol className={"pipeline" + (live.writing ? " busy" : "")}>
          {Object.entries(STEP).map(([id, [name, what]]) => (
            <li key={id}>
              <b>{name}</b>
              <strong><Count value={seconds(stage[id].median)} /></strong>
              <small>{stage[id].count ? `1 in 20 takes over ${seconds(stage[id].p95)}` : "Timed from this release on"}</small>
              <p>{what}</p>
            </li>
          ))}
        </ol>
      </figure>
      <div className="dashTiles">
        <Tile label="First word appears after" value={seconds(stage.first_word.median)} note="What a reader feels" />
        <Tile label="Answers" value={number(data.answers)} note={`${number(data.cached)} reused at no cost`} />
        <Tile label="Failed" value={number(data.failed)} note={tried ? `${percent(data.failed / tried)} of all tries` : "None tried yet"} />
        <Tile label="Being written now" value={`${live.writing} of ${live.slots}`} note={`${number(live.hour)} questions in the last hour`} />
      </div>
      <div className="dashPair">
        <figure className="dashCard">
          <figcaption>The machinery</figcaption>
          <dl className="dashFacts plain">
            <div><dt>Library</dt><dd>{live.ready ? `Ready, ${number(live.passages)} passages` : "Not loaded"}</dd></div>
            <div><dt>Model</dt><dd>{live.model}</dd></div>
            <div><dt>Served by</dt><dd>{live.provider}</dd></div>
          </dl>
        </figure>
        <figure className="dashCard">
          <figcaption>What went wrong</figcaption>
          {data.failures.length === 0 && <p className="dashEmpty">Nothing has failed in this period.</p>}
          <ul className="diary">{data.failures.map((f) => <li key={f.time}><time>{when(f.time)}</time><span>{f.detail}</span></li>)}</ul>
        </figure>
      </div>
      <figure className="dashCard">
        <figcaption>Latest answers</figcaption>
        <div className="tableScroll">
          <table className="dataTable">
            <thead><tr><th>Time</th><th>Answered by</th><th>Model</th><th>Passages</th><th>Took</th><th>Quotations not found</th></tr></thead>
            <tbody>
              {data.latest.map((a, i) => (
                <tr key={i}>
                  <td>{when(a.time)}</td><td>{voiceById(a.by)?.name || (a.by === "general" ? "Automatic" : a.by)}</td><td>{a.cached ? "Reused" : a.model}</td>
                  <td>{a.passages}</td><td>{seconds(a.seconds)}</td><td>{a.misquotes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </figure>
    </>
  );
}

// ---------- finance ----------

export function Finance({ days, onControls }) {
  const { data: f, error } = useLoad(() => api.adminFinance(days), [days]);
  if (!f) return <Waiting error={error} />;
  const { plan } = f;
  const safe = plan.worst_margin >= f.target;
  const series = (key) => Object.entries(f.by_day).map(([day, v]) => ({ label: dayLabel(day), value: v[key] }));
  const split = [
    ["GST, passed on", plan.tax], ["Razorpay", plan.fee], ["Model, if every credit is used", plan.worst_cost], ["Left for you", plan.worst_profit],
  ].map(([name, count]) => ({ name, count }));
  return (
    <>
      <div className="dashTiles">
        <Tile label="Received" value={rupees(f.gross)} note={`${rupees(f.net)} after GST`} />
        <Tile label="Spent on the model" value={rupees(f.model_cost)} note={`${rupees(f.cost_per_answer)} an answer, ${f.measured ? "measured" : "assumed"}`} />
        <Tile label="Profit" value={rupees(f.profit)} note={f.margin == null ? "Nothing received yet" : `${percent(f.margin)} margin, aiming for ${percent(f.target)}`} />
        <Tile label="Paying subscribers" value={number(f.subscribers)} note={f.subscribers_needed == null ? "No number would be enough at this price" : `${number(f.subscribers_needed)} would reach your target`} />
      </div>

      <div className="dashPair">
        <figure className="dashCard">
          <figcaption>Where one month of Pro goes</figcaption>
          <p className={"verdict " + (safe ? "good" : "bad")}>
            {safe ? <Check size={18} /> : <CircleAlert size={18} />}
            {percent(plan.worst_margin)} margin even if a subscriber uses every credit, and about {percent(plan.typical_margin)} in ordinary use
          </p>
          <ol className="dashRank">
            {split.map((r, i) => (
              <li key={r.name} style={{ "--i": i }}><span>{r.name}</span><b>{rupees(r.count)}</b><i style={{ width: `${(Math.max(0, r.count) / plan.price) * 100}%` }} /></li>
            ))}
          </ol>
          <p className="dashEmpty">
            At {rupees(plan.price)} a month. {f.lowest_price != null && `The lowest price that keeps ${percent(f.target)} in the worst case is ${rupees(f.lowest_price)}.`}
          </p>
        </figure>
        <figure className="dashCard">
          <figcaption>This period, added up</figcaption>
          <dl className="dashFacts plain">
            <div><dt>Received</dt><dd>{rupees(f.gross)}</dd></div>
            <div><dt>GST</dt><dd>{rupees(-f.tax)}</dd></div>
            <div><dt>Razorpay</dt><dd>{rupees(-f.fees)}</dd></div>
            <div><dt>Model, all readers</dt><dd>{rupees(-f.model_cost)}</dd></div>
            <div><dt>Server and domain</dt><dd>{rupees(-f.server)}</dd></div>
            <div className="sum"><dt>Profit</dt><dd>{rupees(f.profit)}</dd></div>
          </dl>
          <button type="button" className="quietBtn" onClick={onControls}>Change prices, rates and costs</button>
        </figure>
      </div>

      <div className="dashPair">
        <Columns title="Received a day" points={series("revenue")} unit="" show={rupees} />
        <Columns title="Spent on the model a day" points={series("model")} unit="" show={rupees} />
      </div>
      <Ranking title="Cost by model" rows={f.models.map((m) => ({ name: m.model, count: m.cost }))} show={rupees} empty="No model calls recorded in this period." />
      <p className="dashEmpty">
        Received money comes from Razorpay's signed messages. The exchange rate, GST, Razorpay's share and server cost are the figures under Controls.
        Until {f.assumptions.enough_answers} answers have been written in the period, an answer is taken to cost ${f.assumptions.credit_usd}.
        Ordinary use means {percent(f.assumptions.typical_use)} of a subscriber's credits, which is a guess until you have subscribers.
        {f.unpriced.length > 0 && ` No price is on file for ${f.unpriced.join(", ")}, so it counts as free here.`} Ask an accountant before relying on the tax line.
      </p>
    </>
  );
}

// ---------- stories ----------

export function Stories() {
  const { data, setData, error } = useLoad(() => api.adminSettings(), []);
  const [kind, setKind] = useState("library");
  const [run, note, busy] = useTask();
  if (!data) return <Waiting error={error} />;
  const chosen = data.settings.find((s) => s.key === "featured").value.split(",").filter(Boolean);
  const announcement = data.settings.find((s) => s.key === "announcement");
  const toggle = (id) => run(async () => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    setData((await api.adminSaveSettings({ featured: next.join(",") })).data);
  });
  return (
    <>
      {announcement && (
        <figure className="dashCard adminSwitch">
          <Control setting={announcement} onSave={async (key, value) => setData((await api.adminSaveSettings({ [key]: value })).data)} />
        </figure>
      )}
      <p className="dashEmpty">
        All {STORIES.length} stories take turns on the start page, five a day. Pin up to five to lead until you unpin them; the rest keep taking turns behind.
      </p>
      {note}
      <figure className="dashCard">
        <figcaption>On the start page today</figcaption>
        <div className="storyGrid even five">
          {storiesFor(5, chosen).map((s) => <StoryCard key={s.id} story={s} onClick={() => chosen.includes(s.id) && toggle(s.id)} />)}
        </div>
      </figure>
      <div className="shelfTabs">
        {KINDS.map((k) => <button key={k.id} type="button" className={"shlokaTab" + (k.id === kind ? " active" : "")} aria-pressed={k.id === kind} onClick={() => setKind(k.id)}>{k.label}</button>)}
      </div>
      <ul className="pinList">
        {STORIES.filter((s) => s.kind === kind).map((s) => {
          const on = chosen.includes(s.id);
          return (
            <li key={s.id}>
              <button type="button" aria-pressed={on} disabled={busy || (!on && chosen.length >= 5)} onClick={() => toggle(s.id)}>
                <Pin size={16} fill={on ? "currentColor" : "none"} /> <span>{s.title}</span> <small>{on ? "Pinned" : "Pin"}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------- controls ----------

export function Control({ setting: s, onSave, bare = false }) {
  const [value, setValue] = useState(s.value);
  const [run, note, busy] = useTask();
  useEffect(() => setValue(s.value), [s.value]);
  const save = (next) => run(async () => { await onSave(s.key, next); return "Saved."; }).then((ok) => ok || setValue(s.value));

  if (s.type === "bool") return <><Switch label={s.label} help={s.help} on={s.value} disabled={busy} onChange={save} />{note}</>;
  if (s.choices) {
    return (
      <div className="settingRow">
        <span><b>{s.label}</b>{s.help && <small>{s.help}</small>}{note}</span>
        <span className="segmented">
          {s.choices.map((c) => <button key={c.value} type="button" aria-pressed={s.value === c.value} disabled={busy} onClick={() => save(c.value)}>{c.label}</button>)}
        </span>
      </div>
    );
  }
  const text = s.type === "str";
  const next = text ? value : Number(value);
  if (bare) {
    return (
      <form className="controlInput" onSubmit={(e) => { e.preventDefault(); save(next); }}>
        <input type="number" step="any" aria-label={s.label} min={s.min} max={s.max} value={value} onChange={(e) => setValue(e.target.value)} />
        <small>{s.unit}</small>
        {next !== s.value && value !== "" && <button type="submit" className="quietBtn" disabled={busy}>Save</button>}
        {note}
      </form>
    );
  }
  return (
    <form className="settingRow" onSubmit={(e) => { e.preventDefault(); save(next); }}>
      <label htmlFor={s.key}>
        <b>{s.label}</b>
        <small>{s.help}{!text && ` From ${number(s.min)} to ${number(s.max)}; normally ${number(s.default)}.`}</small>
        {note}
      </label>
      <span className={"controlInput" + (text ? " wide" : "")}>
        {s.unit === "₹" && s.unit}
        <input id={s.key} type={text ? "text" : "number"} step="any" min={s.min} max={s.max} maxLength={text ? s.max : undefined} value={value} onChange={(e) => setValue(e.target.value)} />
        {s.unit !== "₹" && s.unit}
        {next === s.value && s.value !== s.default && s.default !== undefined && <button type="button" className="quietBtn" disabled={busy} onClick={() => save(s.default)}>Reset</button>}
        <button type="submit" className="quietBtn" disabled={busy || next === s.value || (!text && value === "")}>Save</button>
      </span>
    </form>
  );
}

export function Controls() {
  const { data, setData, error } = useLoad(() => api.adminSettings(), []);
  if (!data) return <Waiting error={error} />;
  const shown = data.settings.filter((s) => !["featured", "announcement", "admins_suspended"].includes(s.key) && !s.tier); // under Front page, Admins and Tiers
  const save = async (key, value) => setData((await api.adminSaveSettings({ [key]: value })).data);
  return (
    <>
      <p className="dashEmpty">Changes take effect at once, for every reader, and are written in the diary.</p>
      {[...new Set(shown.map((s) => s.group))].map((group) => (
        <figure key={group} className="dashCard controls">
          <figcaption>{group}</figcaption>
          {shown.filter((s) => s.group === group).map((s) => <Control key={s.key} setting={s} onSave={save} />)}
        </figure>
      ))}
    </>
  );
}

// ---------- database ----------

function TableRows({ name }) {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(() => api.adminTable(name, page), [name, page]);
  if (!data) return <Waiting error={error} />;
  return (
    <>
      <div className="tableScroll">
        <table className="dataTable">
          <thead><tr>{data.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{data.rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v ?? <span className="nothing">empty</span>}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {data.rows.length === 0 && <p className="dashEmpty">No rows here.</p>}
      <div className="dashPager">
        <button type="button" className="quietBtn" disabled={page === 1} onClick={() => setPage(page - 1)}>Back</button>
        <span>Page {page}</span>
        <button type="button" className="quietBtn" disabled={data.rows.length < 25} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </>
  );
}

export function Database() {
  const { data, setData, error } = useLoad(() => api.adminDatabase(), []);
  const [table, setTable] = useState("users");
  const [run, note, busy] = useTask();
  if (!data) return <Waiting error={error} />;
  const task = (name, say) => run(async () => {
    const res = await api.adminDatabaseTask(name);
    setData(res.data);
    return say(res.data.result);
  });
  const latest = data.backups[0];
  return (
    <>
      <div className="dashTiles three">
        <Tile label="Size on disk" value={size(data.bytes)} note={data.engine === "sqlite" ? "SQLite" : data.engine} />
        <Tile label="Rows in all" value={number(data.tables.reduce((n, t) => n + t.rows, 0))} note={`${data.tables.length} tables`} />
        <Tile label="Latest backup" value={latest ? dayLabel(latest.time.slice(0, 10)) : "None"} note={latest ? size(latest.bytes) : "Make one now"} />
      </div>
      <figure className="dashCard">
        <figcaption>Upkeep</figcaption>
        <div className="taskRow">
          <button type="button" className="btnPrimary" disabled={busy} onClick={() => task("backup", (name) => `Saved as ${name}.`)}>{busy ? "Working…" : "Back up now"}</button>
          <button type="button" className="quietBtn" disabled={busy} onClick={() => task("check", (r) => (r === "ok" ? "Every page of the database is sound." : `SQLite reports: ${r}`))}>Check for damage</button>
          <button type="button" className="quietBtn" disabled={busy} onClick={() => task("optimise", () => "Tidied and tuned.")}>Tidy up</button>
          <button type="button" className="quietBtn" disabled={busy} onClick={() => task("forget_answers", (n) => `${n} ready answers forgotten. Each is written afresh when next asked.`)}>Forget ready answers</button>
        </div>
        {note}
        <ul className="backups">
          {data.backups.map((b) => (
            <li key={b.name}><span>{when(b.time)}</span><span>{size(b.bytes)}</span><a className="quietBtn withIcon" href={api.adminBackupUrl(b.name)} download><Download size={15} /> Download</a></li>
          ))}
        </ul>
        <p className="dashEmpty">
          The latest {data.keep} are kept on the server itself. That protects you from a mistake, not from losing the machine, so download one
          now and then. A backup holds every reader's messages: keep it somewhere private.
        </p>
      </figure>
      <figure className="dashCard">
        <figcaption>Look inside</figcaption>
        <div className="shelfTabs">
          {data.tables.map((t) => (
            <button key={t.name} type="button" className={"shlokaTab" + (t.name === table ? " active" : "")} aria-pressed={t.name === table} onClick={() => setTable(t.name)}>
              {t.name.replace(/_/g, " ")}, {number(t.rows)}
            </button>
          ))}
        </div>
        <TableRows key={table} name={table} />
        <p className="dashEmpty">Password hashes and reset tokens are never shown. This view can't change anything.</p>
      </figure>
    </>
  );
}

// ---------- connections and the diary ----------

export function Connections() {
  const { data, error } = useLoad(() => api.adminConnections(), []);
  if (!data) return <Waiting error={error} />;
  return (
    <>
      <p className="dashEmpty">Keys live in backend/.env and are never shown here. After adding one, restart the server.</p>
      {data.connections.map((c) => (
        <figure key={c.id} className="dashCard connection">
          <figcaption>
            {c.name}
            <span className={"verdict " + (c.on ? "good" : "bad")}>{c.on ? <Check size={16} /> : <CircleAlert size={16} />} {c.on ? "Connected" : "Not set up"}</span>
          </figcaption>
          {c.note && <p className="dashEmpty">{c.note}</p>}
          {c.missing.length > 0 && <p>Add to backend/.env: {c.missing.map((k) => <code key={k}>{k}</code>)}</p>}
          {c.addresses.map(([label, address]) => <p key={label}>{label}: <CopyText text={address} /></p>)}
          {c.console && <a className="quietBtn withIcon" href={c.console} target="_blank" rel="noreferrer">Open their console <ExternalLink size={14} /></a>}
        </figure>
      ))}
    </>
  );
}

const KIND = {
  setting: "Setting changed", export: "Questions exported", ingest: "Books added", answer_failed: "An answer failed", backup_download: "Backup downloaded",
  database_backup: "Backup made", database_check: "Database checked", database_optimise: "Database tidied", person_grant: "Pro given", person_revoke: "Pro ended",
  person_close: "Account closed", person_reopen: "Account reopened", person_sign_out: "Signed out everywhere", person_reset_link: "Reset link made",
  person_restrict: "Stopped from asking", person_unrestrict: "May ask again", person_credits: "Own credits set", guest_delete: "Guest conversations deleted",
  restrict: "Address restricted", lift: "Restriction lifted", discount: "Discount made", discount_off: "Discount stopped", discount_on: "Discount started again",
  database_forget_answers: "Ready answers forgotten",
  admin_set: "Admin powers set", admin_end: "Admin made a reader", person_delete: "Account deleted", facebook_deletion: "Facebook data deleted",
};

export function Diary() {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(() => api.adminEvents(page), [page]);
  if (!data) return <Waiting error={error} />;
  return (
    <>
      <p className="dashEmpty">Everything done by superusers and admins, and every answer that failed. Nothing here can be edited.</p>
      {data.events.length === 0 && <p className="dashEmpty">Nothing yet.</p>}
      <ul className="diary">
        {data.events.map((e, i) => (
          <li key={i}><time>{when(e.time)}</time><span><b>{KIND[e.kind] || e.kind}</b>{e.detail && <> <ArrowRight size={13} aria-hidden="true" /> {e.detail}</>}{e.actor && <small>{e.actor}</small>}</span></li>
        ))}
      </ul>
      <Pager page={page} pages={data.pages} onPage={setPage} />
    </>
  );
}
