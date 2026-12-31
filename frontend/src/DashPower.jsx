import React, { useEffect, useState } from "react";
import { Ban, Check, ChevronDown, CircleAlert, Gift, Percent, Search, ShieldCheck, UserRound, Users } from "lucide-react";
import api from "./api";
import { Control, useTask } from "./DashPanels";
import { Switch } from "./Settings";
import { voiceById } from "./voices";
import { Count, Pager, Spark, Waiting, dayLabel, number, percent, rupees, useLoad, useRank, when } from "./dashParts";

// Who comes, what each tier gets, who may not ask, money off, and who else is trusted with any of it.

const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const LENGTHS = [["1", "a day"], ["7", "a week"], ["30", "30 days"], ["365", "a year"], ["", "until I lift it"]];

/** Stops an address from asking. An address is often shared, so the choice of whom it covers comes first. */
export function RestrictForm({ address = "", onDone }) {
  const [form, setForm] = useState({ address, covers: "guests", days: "30", reason: "" });
  const [run, note, busy] = useTask();
  const { owner } = useRank();
  const lengths = owner ? LENGTHS : LENGTHS.slice(0, 3);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await api.adminRestrict({ ...form, days: form.days ? Number(form.days) : null });
      if (!address) setForm({ ...form, address: "", reason: "" });
      await onDone();
      return "Restricted. They can still read.";
    });
  };
  return (
    <form className="powerForm" onSubmit={submit}>
      <label>Address<input value={form.address} onChange={set("address")} readOnly={!!address} placeholder="203.0.113.7" /></label>
      <label>Covers
        <select value={form.covers} onChange={set("covers")}><option value="guests">Guests only</option>{owner && <option value="everyone">Everyone there</option>}</select>
      </label>
      <label>For
        <select value={form.days} onChange={set("days")}>{lengths.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
      </label>
      <label className="grow">Why, for your own memory<input value={form.reason} maxLength={200} onChange={set("reason")} /></label>
      <button type="submit" className="btnPrimary" disabled={busy || !form.address.trim()}><Ban size={16} /> Restrict</button>
      {note}
    </form>
  );
}

const Days = ({ by_day }) => <Spark title="Questions in the last 30 days" points={Object.entries(by_day).map(([day, value]) => ({ label: dayLabel(day), value }))} />;

export function SessionList({ sessions, onSession }) {
  if (!sessions.length) return <p className="dashEmpty">No conversations.</p>;
  return (
    <ul className="miniSessions">
      {sessions.map((s) => (
        <li key={s.id}><button type="button" onClick={() => onSession(s.id)}><b>{s.first_question}</b><span>{when(s.ended)}, {plural(s.questions, "question")}</span></button></li>
      ))}
    </ul>
  );
}

function VisitList({ visits }) {
  if (!visits.length) return <p className="dashEmpty">No visits on record.</p>;
  return (
    <div className="tableScroll">
      <table className="dataTable">
        <thead><tr><th>Address</th><th>Device</th><th>Opened the page</th><th>First</th><th>Latest</th></tr></thead>
        <tbody>
          {visits.map((v, i) => (
            <tr key={i}><td>{v.address}{v.restriction && <span className="tag warn">Restricted</span>}</td><td>{v.device}</td><td>{plural(v.times, "time")}</td><td>{when(v.first_seen)}</td><td>{when(v.last_seen)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One reader, up close. */
export function PersonDetail({ id, onSession, onChange }) {
  const { data, error, reload } = useLoad(() => api.adminPerson(id), [id]);
  const [address, setAddress] = useState("");
  const { owner, can } = useRank();
  if (!data) return <Waiting error={error} />;
  const open = [...new Map(data.visits.filter((v) => !v.restriction).map((v) => [v.address, v])).keys()];
  return (
    <div className="upClose">
      <div className="upCloseRow">
        <Days by_day={data.by_day} />
        <dl className="dashFacts plain">
          <div><dt>Answers they liked</dt><dd>{number(data.up)}</dd></div>
          <div><dt>Answers they didn't</dt><dd>{number(data.down)}</dd></div>
          {owner && <div><dt>Paid so far</dt><dd>{rupees(data.paid)}</dd></div>}
          <div><dt>Asks mostly</dt><dd>{data.guides.slice(0, 2).map((g) => voiceById(g.name)?.name || (g.name === "council" ? "Councils" : "Automatic")).join(", ") || "–"}</dd></div>
        </dl>
      </div>
      {can("conversations") && <><h4>Latest conversations</h4><SessionList sessions={data.sessions} onSession={onSession} /></>}
      <h4>Where they come from</h4>
      <VisitList visits={data.visits} />
      {open.length > 0 && (
        <label className="inlinePick">Restrict one of these addresses
          <select value={address} onChange={(e) => setAddress(e.target.value)}><option value="">Choose</option>{open.map((a) => <option key={a}>{a}</option>)}</select>
        </label>
      )}
      {address && <RestrictForm key={address} address={address} onDone={async () => { await reload(); await onChange(); }} />}
    </div>
  );
}

function GuestDetail({ guest, onSession, onChange }) {
  const { data, error } = useLoad(() => api.adminGuest(guest.key), [guest.key]);
  const [mode, setMode] = useState(null); // null | "restrict" | "delete"
  const [run, note, busy] = useTask();
  const { owner, can } = useRank();
  if (!data) return <Waiting error={error} />;
  return (
    <div className="upClose">
      <Days by_day={data.by_day} />
      {can("conversations") && <><h4>Conversations</h4><SessionList sessions={data.sessions} onSession={onSession} /></>}
      {data.visits.length > 0 && <><h4>Devices</h4><VisitList visits={data.visits} /></>}
      <div className="personActions">
        {guest.address && !guest.restriction && <button type="button" className="quietBtn" aria-expanded={mode === "restrict"} onClick={() => setMode(mode === "restrict" ? null : "restrict")}>Restrict this address…</button>}
        {guest.restriction && <button type="button" className="quietBtn" disabled={busy} onClick={() => run(async () => { await api.adminLift(guest.restriction); await onChange(); })}>Lift the restriction</button>}
        {owner && guest.questions > 0 && <button type="button" className="quietBtn danger" aria-expanded={mode === "delete"} onClick={() => setMode(mode === "delete" ? null : "delete")}>Delete what they wrote…</button>}
      </div>
      {mode === "restrict" && <RestrictForm address={guest.address} onDone={onChange} />}
      {mode === "delete" && (
        <div className="personDelete">
          <p>This deletes every conversation asked from here without an account, from all time. It can't be undone.</p>
          <button type="button" className="btnPrimary danger" disabled={busy} onClick={() => run(async () => { await api.adminDeleteGuest(guest.key); await onChange(); })}>Delete these conversations</button>
        </div>
      )}
      {note}
    </div>
  );
}

function Guests({ days, onSession }) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const { data, error, reload } = useLoad(() => api.adminGuests({ days, q, sort, page }), [days, q, sort, page]);
  return (
    <div className="guestList">
      <div className="dashFilters">
        <form onSubmit={(e) => { e.preventDefault(); setQ(typed); setPage(1); }}>
          <Search size={16} />
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Part of an address, or a device" aria-label="Search guests" />
        </form>
        <select value={sort} aria-label="Order" onChange={(e) => { setSort(e.target.value); setPage(1); }}>
          <option value="recent">Latest first</option><option value="questions">Most questions first</option>
        </select>
        {data && <span>{plural(data.total, "row", "rows")}</span>}
      </div>
      {!data && <Waiting error={error} />}
      {data?.guests.length === 0 && <p className="dashEmpty">Nobody here in this period.</p>}
      <ul className="dashSessions">
        {data?.guests.map((g) => (
          <li key={g.key}>
            <button type="button" aria-expanded={open === g.key} onClick={() => setOpen(open === g.key ? null : g.key)}>
              <b>{g.address || "Before addresses were noted, or since forgotten"}</b>
              <span>{[g.devices.join(", "), `latest ${when(g.last_seen)}`, g.times > 0 && `opened the page ${plural(g.times, "time")}`].filter(Boolean).join(" · ")}</span>
              <span className="dashMarks">
                {g.restriction && <span className="warn"><Ban size={14} /> Restricted</span>}
                {g.joined > 0 && <span>{plural(g.joined, "account")} made</span>}
                <span>{plural(g.questions, "question")}</span>
              </span>
            </button>
            {open === g.key && <GuestDetail guest={g} onSession={onSession} onChange={reload} />}
          </li>
        ))}
      </ul>
      {data && <Pager page={page} pages={data.pages} onPage={setPage} />}
      {data && (
        <p className="dashEmpty">
          One address can be a whole home, school or phone network. {data.keep_days ? `Full addresses are forgotten after ${data.keep_days} days` : "Full addresses are never written down"}, and rows after 90. You can change the first under Controls.
        </p>
      )}
    </div>
  );
}

const TIER = { guest: ["Guests", "No account"], member: ["Members", "Free account"], pro: ["Pro readers", "Paid or given"] };

/** The three kinds of reader side by side. Guests are one row, which opens by address. */
export function Audience({ days, onSession, onShow }) {
  const { data, error } = useLoad(() => api.adminAudience(days), [days]);
  const [open, setOpen] = useState(false);
  if (!data) return <Waiting error={error} />;
  const all = data.tiers.reduce((n, t) => n + t.questions, 0);
  return (
    <figure className="dashCard audience">
      <figcaption>Who asks</figcaption>
      <ul>
        {data.tiers.map((t, i) => {
          const guest = t.tier === "guest";
          return (
            <li key={t.tier}>
              <button type="button" aria-expanded={guest ? open : undefined} onClick={() => (guest ? setOpen(!open) : onShow(t.tier))}>
                <span className="audienceWho">{guest ? <Users size={20} /> : <UserRound size={20} />}<span><b>{TIER[t.tier][0]}</b><small>{TIER[t.tier][1]}</small></span></span>
                <span className="audienceShare">
                  <i><i style={{ width: `${all ? (t.questions / all) * 100 : 0}%`, "--i": i * 3 }} /></i>
                  <small>{all ? percent(t.questions / all) : "0%"} of questions</small>
                </span>
                <span className="audienceNumber"><b><Count value={number(t.questions)} /></b><small>questions</small></span>
                <span className="audienceNumber"><b><Count value={number(t.readers)} /></b><small>{t.readers === 1 ? "reader asked" : "readers asked"}</small></span>
                <span className="audienceNumber"><b><Count value={number(guest ? t.addresses : t.accounts)} /></b><small>{guest ? (t.addresses === 1 ? "address" : "addresses") : (t.accounts === 1 ? "account" : "accounts")}</small></span>
                {guest ? <ChevronDown size={18} className={open ? "turned" : ""} /> : <Search size={16} />}
              </button>
              {guest && open && <Guests days={days} onSession={onSession} />}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

// ---------- restrictions ----------

export function Restrictions() {
  const { data, error, reload } = useLoad(() => api.adminRestrictions(), []);
  const [run, note, busy] = useTask();
  const { owner } = useRank();
  return (
    <>
      <p className="dashEmpty">
        A restricted address can read everything but can't ask, and nobody there can make an account. {owner ? "Your own account is never held back." : "You can restrict guests for up to 30 days, and lift what you set yourself."} Write 203.0.113.0/24 for a whole network. To pause one reader wherever they are, open them under People.
      </p>
      <figure className="dashCard"><figcaption>Restrict an address</figcaption><RestrictForm onDone={reload} /></figure>
      {!data && <Waiting error={error} />}
      {data && (
        <figure className="dashCard">
          <figcaption>Restricted now</figcaption>
          {note}
          {data.restrictions.length === 0 && <p className="dashEmpty">Nobody. Every address may ask.</p>}
          <ul className="powerList">
            {data.restrictions.map((r) => (
              <li key={r.id} className={r.over ? "over" : ""}>
                <span><b>{r.network}</b><small>{[r.covers === "everyone" ? "Everyone there" : "Guests only", r.over ? "ended" : r.until ? `until ${when(r.until)}` : "until lifted", r.reason].filter(Boolean).join(" · ")}</small></span>
                {(owner || r.yours) && <button type="button" className="quietBtn" disabled={busy} onClick={() => run(async () => { await api.adminLift(r.id); await reload(); })}>{r.over ? "Remove" : "Lift"}</button>}
              </li>
            ))}
          </ul>
        </figure>
      )}
    </>
  );
}

// ---------- tiers ----------

const TIERS = [["guest", "Guests"], ["member", "Members"], ["pro", "Pro"]];

/** One row for each thing a tier decides, one column for each tier, and a choice for all three at once. */
export function Tiers({ onDiscounts }) {
  const { data, setData, error } = useLoad(() => api.adminSettings(), []);
  const [run, note, busy] = useTask();
  if (!data) return <Waiting error={error} />;
  const rows = new Map();
  data.settings.filter((s) => s.tier).forEach((s) => rows.set(s.label, { ...rows.get(s.label), [s.tier]: s, help: rows.get(s.label)?.help || s.help }));
  const save = async (changes) => setData((await api.adminSaveSettings(changes)).data);
  const all = (row, value) => run(() => save(Object.fromEntries(TIERS.map(([t]) => [row[t].key, value]))));
  const pro = data.settings.find((s) => s.key === "pro_price_inr");
  return (
    <>
      <p className="dashEmpty">What each kind of reader gets. Changes take effect at once.</p>
      {note}
      <div className="tierTable" role="table" aria-label="What each tier gets">
        <div role="row" className="tierHead">
          <span role="columnheader" />
          {TIERS.map(([t, label]) => <b key={t} role="columnheader">{label}<small>{t === "pro" ? (pro ? `${rupees(pro.value)} a month` : "") : "Free"}</small></b>)}
        </div>
        {[...rows].map(([label, row]) => {
          const same = row.guest.choices || row.guest.type === "bool";
          const options = row.guest.choices || [{ value: true, label: "Yes" }, { value: false, label: "No" }];
          return (
            <div role="row" key={label}>
              <span role="rowheader"><b>{label}</b><small>{row.help}</small>
                {same && (
                  <label className="inlinePick">The same for all
                    <select value="" disabled={busy} onChange={(e) => all(row, options[Number(e.target.value)].value)}>
                      <option value="" disabled>Choose</option>
                      {options.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}
                    </select>
                  </label>
                )}
              </span>
              {TIERS.map(([t, name]) => (
                <span role="cell" key={t} data-tier={name}>
                  {same ? (
                    <select
                      aria-label={`${label}, ${name}`} disabled={busy} value={options.findIndex((o) => o.value === row[t].value)}
                      onChange={(e) => run(() => save({ [row[t].key]: options[Number(e.target.value)].value }))}
                    >
                      {options.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}
                    </select>
                  ) : <Control bare setting={{ ...row[t], label: `${label}, ${name}` }} onSave={(key, value) => save({ [key]: value })} />}
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <button type="button" className="quietBtn tiersOffer" onClick={onDiscounts}>Offer money off Pro</button>
    </>
  );
}

// ---------- discounts ----------

const EMPTY = { kind: "percent", percent: "15", gift_days: "30", code: "", days: "14", max_uses: "", anyway: false };

function NewDiscount({ onMade }) {
  const [form, setForm] = useState(EMPTY);
  const [look, setLook] = useState(null);
  const [run, note, busy] = useTask();
  const { owner } = useRank();
  const gift = form.kind === "gift";
  const off = Number(form.percent);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  useEffect(() => {
    if (gift || !(off >= 1 && off <= 90)) return setLook(null);
    let current = true;
    const soon = setTimeout(() => api.adminDiscountOutlook(off).then((res) => current && setLook(res.data)).catch(() => current && setLook(null)), 250);
    return () => { current = false; clearTimeout(soon); };
  }, [gift, off]);

  const loss = !gift && look?.worst_profit < 0;
  const whole = (text) => (text === "" ? null : Number(text));
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const res = await api.adminAddDiscount({
        code: form.code || null, days: whole(form.days), max_uses: whole(form.max_uses),
        ...(gift ? { gift_days: whole(form.gift_days) } : { percent: whole(form.percent), anyway: form.anyway }),
      });
      onMade(res.data);
      setForm({ ...EMPTY, kind: form.kind });
      return "Made. It works from now.";
    });
  };
  return (
    <figure className="dashCard">
      <figcaption>Make one</figcaption>
      <span className="segmented">
        <button type="button" aria-pressed={!gift} onClick={() => setForm({ ...form, kind: "percent" })}><Percent size={16} /> Money off</button>
        <button type="button" aria-pressed={gift} onClick={() => setForm({ ...form, kind: "gift" })}><Gift size={16} /> Free days of Pro</button>
      </span>
      <form className="powerForm" onSubmit={submit}>
        {gift
          ? <label>Days of Pro<input type="number" required min="1" max={owner ? 366 : 31} value={form.gift_days} onChange={set("gift_days")} /></label>
          : <label>Percent off<input type="number" required min="1" max={owner ? 90 : 30} value={form.percent} onChange={set("percent")} /></label>}
        <label>Code{!gift && owner && <small>Empty: a sale for everybody</small>}<input value={form.code} required={gift || !owner} maxLength={24} placeholder={gift ? "DIWALI26" : ""} onChange={set("code")} /></label>
        <label>Runs for, in days{owner && <small>Empty: until you stop it</small>}<input type="number" min="1" required={!owner} max={owner ? 3650 : 31} value={form.days} onChange={set("days")} /></label>
        <label>How many can use it{!gift && owner && <small>Empty: no limit</small>}<input type="number" min="1" required={gift || !owner} max={owner ? undefined : 100} value={form.max_uses} onChange={set("max_uses")} /></label>
        {!gift && look && (
          <p className={"verdict " + (look.worst_margin >= look.target ? "good" : "bad")}>
            {look.worst_margin >= look.target ? <Check size={18} /> : <CircleAlert size={18} />}
            <span>
              {rupees(look.price)} a month leaves you {percent(look.typical_margin)} in ordinary use and {percent(look.worst_margin)} if every credit is spent.
              {look.worst_margin < look.target && ` You aim for ${percent(look.target)}.`}
            </span>
          </p>
        )}
        {loss && owner && <label className="tick"><input type="checkbox" checked={form.anyway} onChange={(e) => setForm({ ...form, anyway: e.target.checked })} /> A subscriber who uses everything would cost you money. Go ahead anyway.</label>}
        <button type="submit" className="btnPrimary" disabled={busy || (loss && !(owner && form.anyway))}>{gift ? "Make the gift" : "Start the discount"}</button>
        {note}
      </form>
    </figure>
  );
}

export function Discounts() {
  const { data, setData, error } = useLoad(() => api.adminDiscounts(), []);
  const [run, note, busy] = useTask();
  const { owner } = useRank();
  if (!data) return <Waiting error={error} />;
  return (
    <>
      <p className="dashEmpty">
        Pro is {rupees(data.price)} a month. A discount lasts for as long as its subscriber stays. A code of free days works even without a payment service.
        {!data.can_buy && " Razorpay isn't connected yet, so money off will show only once it is."}
      </p>
      <NewDiscount onMade={setData} />
      <figure className="dashCard">
        <figcaption>All of them</figcaption>
        {note}
        {data.discounts.length === 0 && <p className="dashEmpty">None yet.</p>}
        <ul className="powerList">
          {data.discounts.map((d) => (
            <li key={d.id} className={d.on ? "" : "over"}>
              <span>
                <b>{d.percent ? `${d.percent}% off` : `${d.gift_days} days of Pro`}, {d.code ? <code>{d.code}</code> : "for everybody"}</b>
                <small>{[
                  d.price && `${rupees(d.price)} a month`, d.max_uses ? `used ${number(d.used)} of ${number(d.max_uses)}` : `used ${plural(d.used, "time")}`,
                  d.subscribers > 0 && plural(d.subscribers, "subscriber"), d.off ? "stopped" : !d.on ? "over" : d.until ? `until ${when(d.until)}` : "until you stop it",
                ].filter(Boolean).join(" · ")}</small>
              </span>
              {(owner || d.yours) && <button type="button" className="quietBtn" disabled={busy} onClick={() => run(async () => { setData((await api.adminSwitchDiscount(d.id, !d.off)).data); })}>{d.off ? "Start again" : "Stop"}</button>}
            </li>
          ))}
        </ul>
      </figure>
    </>
  );
}

// ---------- admins ----------

function PowerPicker({ powers, chosen, onChange, disabled }) {
  const flip = (id) => onChange(chosen.includes(id) ? chosen.filter((p) => p !== id) : [...chosen, id]);
  return (
    <fieldset className="powerGrid" disabled={disabled} aria-label="Powers">
      {powers.map((p) => (
        <label key={p.id}>
          <input type="checkbox" checked={chosen.includes(p.id)} onChange={() => flip(p.id)} />
          <b>{p.label}</b><small>{p.help}</small>
        </label>
      ))}
    </fieldset>
  );
}

function AdminCard({ admin: a, powers, onSet }) {
  const [chosen, setChosen] = useState(a.powers);
  const [run, note, busy] = useTask();
  const [sure, setSure] = useState(false);
  const changed = [...chosen].sort().join() !== [...a.powers].sort().join();
  const ruler = a.role === "superuser";
  return (
    <figure className="dashCard adminCard">
      <header>
        <b>{a.name}{a.you && " (you)"}</b>
        <span>{a.email}</span>
        <span className="tag">{ruler ? "Superuser" : "Admin"}</span>
        {a.closed && <span className="tag warn">Account closed</span>}
        <span>{a.last_seen ? `Last here ${when(a.last_seen)}` : "Not seen yet"}, {plural(a.actions, "action")} in 30 days</span>
      </header>
      {ruler ? <p className="dashEmpty">May do everything, and is the only rank that can make or end an admin.</p> : (
        <>
          <PowerPicker powers={powers} chosen={chosen} onChange={setChosen} disabled={a.fixed || busy} />
          {a.fixed ? <p className="dashEmpty">Named in ADMIN_EMAILS on the server, so it is changed there.</p> : (
            <div className="personActions">
              <button type="button" className="btnPrimary" disabled={busy || !changed || !chosen.length} onClick={() => run(async () => { await onSet(a.email, chosen); return "Saved. It counts from their next click."; })}>Save powers</button>
              {sure
                ? <><button type="button" className="quietBtn danger" disabled={busy} onClick={() => run(() => onSet(a.email, []))}>Yes, make them a reader</button><button type="button" className="quietBtn" onClick={() => setSure(false)}>Keep them</button></>
                : <button type="button" className="quietBtn danger" onClick={() => setSure(true)}>Take every power back…</button>}
            </div>
          )}
        </>
      )}
      {note}
    </figure>
  );
}

/** Who helps to run the site, and with what. Only a superuser sees this. */
export function Admins() {
  const { data, setData, error, reload } = useLoad(() => api.adminAdmins(), []);
  const [email, setEmail] = useState("");
  const [chosen, setChosen] = useState(["insights"]);
  const [run, note, busy] = useTask();
  if (!data) return <Waiting error={error} />;
  const set = async (address, powers) => setData((await api.adminSetAdmin(address, powers)).data);
  return (
    <>
      <p className="dashEmpty">
        Three ranks. You, the superuser, may do everything. An admin holds only the powers you tick, within limits, and can't touch your account or another admin's. A reader has none.
        Money, settings, the database, keys, the diary and deleting people stay with you.
      </p>
      <figure className="dashCard adminSwitch">
        <Switch
          label="Suspend every admin" help="Takes all their powers away at once, and gives them back when you turn it off." on={data.suspended} disabled={busy}
          onChange={(on) => run(async () => { await api.adminSaveSettings({ admins_suspended: on }); await reload(); return on ? "Suspended. Only superusers can act now." : "Their powers are back."; })}
        />
      </figure>
      <figure className="dashCard">
        <figcaption>Make somebody an admin</figcaption>
        <form onSubmit={(e) => { e.preventDefault(); run(async () => { await set(email, chosen); setEmail(""); return "Done. They will find the dashboard in their menu."; }); }}>
          <div className="powerForm adminEmail"><label className="grow">The email of their account<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label></div>
          <PowerPicker powers={data.powers} chosen={chosen} onChange={setChosen} disabled={busy} />
          <button type="submit" className="btnPrimary withIcon" disabled={busy || !email || !chosen.length}><ShieldCheck size={16} /> Give these powers</button>
        </form>
        {note}
      </figure>
      {data.admins.map((a) => <AdminCard key={`${a.id}${a.powers}`} admin={a} powers={data.powers} onSet={set} />)}
    </>
  );
}
