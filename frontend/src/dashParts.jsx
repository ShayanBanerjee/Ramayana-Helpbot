import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

// The dashboard's shared pieces. Every chart is one series in one colour with its numbers beside it:
// where two things need comparing they get a chart each, never two scales on one.

export const number = (n) => (n ?? 0).toLocaleString();
export const percent = (x) => (x == null ? "–" : `${Math.round(x * 100)}%`);
export const utc = (iso) => new Date(iso + "Z"); // the server sends UTC without a zone
export const rupees = (n) => (n < 0 ? "−" : "") + "₹" + Math.abs(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 });
export const size = (bytes) => (bytes == null ? "–" : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
export const when = (iso) => utc(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const dayLabel = (day) => new Date(day + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
const still = () =>
  document.documentElement.hasAttribute("data-calm") || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Who is looking. It decides what is drawn; the server decides what is allowed. */
export const Rank = createContext({ owner: true, powers: [] });
export function useRank() {
  const { owner, powers } = useContext(Rank);
  return { owner, can: (power) => owner || powers.includes(power) };
}

/** A figure that counts up to its value, keeping whatever is written around the number. */
export function Count({ value }) {
  const text = String(value);
  const [shown, setShown] = useState(text);
  const from = useRef(0);
  useEffect(() => {
    const [found] = text.match(/\d[\d,]*(\.\d+)?/) || [];
    const target = found && Number(found.replace(/,/g, ""));
    const start = from.current;
    from.current = target || 0;
    if (!found || target === start || still()) return void setShown(text);
    const decimals = (found.split(".")[1] || "").length;
    const began = performance.now();
    let frame;
    const step = (now) => {
      const t = Math.min(1, (now - began) / 700);
      const at = start + (target - start) * (1 - (1 - t) ** 3);
      setShown(t === 1 ? text : text.replace(found, at.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return <span className="count" aria-label={text}>{shown}</span>;
}

/** Loads a panel's data, again whenever `keys` change. `reload` fetches without clearing the screen. */
export function useLoad(fetch, keys) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const latest = useRef(0);
  const reload = () => {
    const mine = ++latest.current; // a slow reply to an old filter must not replace a newer one
    setError(false);
    return fetch().then((res) => mine === latest.current && setData(res.data)).catch(() => mine === latest.current && setError(true));
  };
  useEffect(() => {
    reload();
    return () => {
      latest.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, keys);
  return { data, setData, error, reload };
}

export function Waiting({ error }) {
  return error ? <p className="authError">Could not load this. Please try again in a moment.</p> : <p className="dashEmpty">Counting…</p>;
}

export function Pager({ page, pages, onPage, labels = ["Newer", "Older"] }) {
  if (!(pages > 1)) return null;
  return (
    <div className="dashPager">
      <button type="button" className="quietBtn" disabled={page <= 1} onClick={() => onPage(page - 1)}>{labels[0]}</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="quietBtn" disabled={page >= pages} onClick={() => onPage(page + 1)}>{labels[1]}</button>
    </div>
  );
}

/** Thirty days at a glance: a line with its shape and nothing else, for beside a number. Bars, because a day is a count. */
export function Spark({ points, title }) {
  const top = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((n, p) => n + p.value, 0);
  return (
    <span className="spark" role="img" aria-label={`${title || "By day"}: ${number(total)} in all, at most ${number(Math.max(...points.map((p) => p.value)))} in a day`}>
      {title && <small>{title}</small>}
      <span>{points.map((p, i) => <i key={i} title={`${p.label}: ${number(p.value)}`} style={{ height: `${(p.value / top) * 100}%`, "--i": (i / points.length) * 24 }} />)}</span>
    </span>
  );
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hour = (h) => `${String(h % 24).padStart(2, "0")}:00`;

/** A week by the hour, darker where more was asked. `counts` runs from Monday 00:00 UTC; it is shown on the viewer's clock. */
export function Week({ title, counts, unit }) {
  const [at, setAt] = useState(null);
  const shift = Math.round(-new Date().getTimezoneOffset() / 60);
  const local = counts.map((_, i) => counts[(i - shift + 168) % 168]);
  const top = Math.max(...local);
  const busiest = local.indexOf(top);
  const named = (i) => `${DAYS[Math.floor(i / 24)]}, ${hour(i)}`;
  return (
    <figure className="dashCard week">
      <figcaption>{title}</figcaption>
      {top === 0 ? <p className="dashEmpty">Nothing yet in this period.</p> : (<>
        <p className="dashEmpty" aria-live="off">{at === null ? <>Busiest: <b>{named(busiest)}</b>, {number(top)} {unit}</> : <><b>{named(at)}</b>, {number(local[at])} {unit}</>}</p>
        <div className="weekGrid" onMouseLeave={() => setAt(null)}>
          {DAYS.map((d, row) => (
            <React.Fragment key={d}>
              <small>{d.slice(0, 3)}</small>
              {local.slice(row * 24, row * 24 + 24).map((n, h) => (
                <i key={h} onMouseEnter={() => setAt(row * 24 + h)} style={{ "--heat": n ? 0.16 + 0.84 * (n / top) : 0 }} />
              ))}
            </React.Fragment>
          ))}
          <small />
          {[0, 6, 12, 18].map((h) => <small key={h} className="weekHour">{hour(h)}</small>)}
        </div>
        <details className="dashTable">
          <summary>Show as a table</summary>
          <table><tbody>{local.map((n, i) => n > 0 && <tr key={i}><th>{named(i)}</th><td>{number(n)}</td></tr>)}</tbody></table>
        </details>
      </>)}
    </figure>
  );
}

function Change({ now, before }) {
  const change = before ? (now - before) / before : 0;
  if (Math.abs(change) < 0.005) return <small>{before ? "Same as the period before" : "Nothing in the period before"}</small>;
  return (
    <small>
      {change > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
      {percent(Math.abs(change))} {change > 0 ? "more" : "less"} than before
    </small>
  );
}

export function Tile({ label, value, note }) {
  return (
    <div className="dashTile">
      <span>{label}</span>
      <b><Count value={value} /></b>
      <small>{note}</small>
    </div>
  );
}

/** Several counts, one large chart: choosing a count draws it. `metrics` are {id, label, now, before, points, unit}. */
export function Explorer({ metrics }) {
  const [id, setId] = useState(metrics[0].id);
  const shown = metrics.find((m) => m.id === id);
  return (
    <figure className="dashCard explorer">
      <div className="metrics" role="group" aria-label="What to draw">
        {metrics.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === id} onClick={() => setId(m.id)}>
            <span>{m.label}</span><b><Count value={number(m.now)} /></b><Change now={m.now} before={m.before} />
          </button>
        ))}
      </div>
      <Columns key={id} title={`${shown.label} a day`} points={shown.points} unit={shown.unit} />
    </figure>
  );
}

/** A share of a whole, with its number inside. `share` is 0 to 1, or null when there is nothing to divide. */
export function Ring({ share, label, note }) {
  return (
    <div className="ring">
      <svg viewBox="0 0 80 80" role="img" aria-label={`${label}: ${percent(share)}`}>
        <circle cx="40" cy="40" r="35" />
        {share > 0 && <circle key={share} cx="40" cy="40" r="35" pathLength="100" strokeDasharray="100 200" style={{ strokeDashoffset: 100 - Math.min(1, share) * 100 }} />}
        <text x="40" y="46">{percent(share)}</text>
      </svg>
      <b>{label}</b>
      <small>{note}</small>
    </div>
  );
}

/** One series over time: thin columns, a tooltip on each, and the numbers as a table. */
export function Columns({ title, points, unit, show = number }) {
  const [at, setAt] = useState(null);
  const top = Math.max(0, ...points.map((p) => p.value));
  const every = Math.ceil(points.length / 6);
  return (
    <figure className="dashCard dashColumns">
      <figcaption>{title}</figcaption>
      {top === 0 ? <p className="dashEmpty">Nothing yet in this period.</p> : (<>
      <div className="dashPlot" onMouseLeave={() => setAt(null)}>
        <span className="dashMax">{show(top)}</span>
        {points.map((p, i) => (
          <div key={p.label} className={"dashCol" + (i === at ? " on" : "")} onMouseEnter={() => setAt(i)}>
            {p.value > 0 && <i style={{ height: `${(p.value / top) * 100}%`, "--i": (i / points.length) * 24 }} />}
          </div>
        ))}
        {at !== null && (
          <div className="dashTip" style={{ left: `${((at + 0.5) / points.length) * 100}%` }} data-side={at > points.length / 2 ? "left" : "right"}>
            <b>{show(points[at].value)}</b> {unit}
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
            {points.filter((p) => p.value > 0).map((p) => <tr key={p.label}><th>{p.label}</th><td>{show(p.value)}</td></tr>)}
          </tbody>
        </table>
      </details>
      </>)}
    </figure>
  );
}

/** Several rankings in one card, one at a time. */
export function PickRanking({ title, lists }) {
  const [at, setAt] = useState(0);
  return (
    <figure className="dashCard pickRank">
      <figcaption>{title}</figcaption>
      <span className="segmented">
        {lists.map((l, i) => <button key={l.title} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{l.title}</button>)}
      </span>
      <Bars key={at} {...lists[at]} />
    </figure>
  );
}

/** A ranking. Every bar carries its name and number, so it is its own table. */
export function Ranking({ title, ...list }) {
  return <figure className="dashCard"><figcaption>{title}</figcaption><Bars {...list} /></figure>;
}

function Bars({ rows, name = (x) => x, show = number, empty = "Nothing yet in this period." }) {
  const top = Math.max(...rows.map((r) => r.count)) || 1;
  return (
    <>
      {rows.length === 0 && <p className="dashEmpty">{empty}</p>}
      <ol className="dashRank">
        {rows.map((r, i) => (
          <li key={r.name} style={{ "--i": i }}>
            <span>{name(r.name)}</span>
            <b>{show(r.count)}</b>
            <i style={{ width: `${Math.max(0, r.count / top) * 100}%` }} />
          </li>
        ))}
      </ol>
    </>
  );
}
