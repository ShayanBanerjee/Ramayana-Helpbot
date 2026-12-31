import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import api from "./api";
import problem from "./problem";
import Room from "./Room";

const day = (iso) => new Date(iso + "Z").toLocaleDateString(undefined, { day: "numeric", month: "long" });
const resetsAt = (usage) =>
  usage.period === "month"
    ? `Starts again on ${day(usage.resets)}`
    : `Starts again at ${new Date(usage.resets + "Z").toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;

export function UsageMeter({ usage }) {
  if (usage.unlimited) return <p className="usageMeter"><b>{usage.used} credits used {usage.period === "month" ? "this month" : "today"}</b><span>As a superuser you have no limit.</span></p>;
  return (
    <div className="usageMeter">
      <b>{usage.remaining} of {usage.limit} credits left {usage.period === "month" ? "this month" : "today"}</b>
      <span className="meter" role="progressbar" aria-label="Credits left" aria-valuemin={0} aria-valuemax={usage.limit} aria-valuenow={usage.remaining}>
        <i style={{ width: `${(usage.remaining / usage.limit) * 100}%` }} />
      </span>
      <span>{resetsAt(usage)}</span>
    </div>
  );
}

function Plan({ name, price, line, points, mine, children, best }) {
  return (
    <section className={"plan" + (best ? " best" : "")} aria-label={name}>
      <h3>{name}</h3>
      <p className="planPrice">{price}</p>
      <p>{line}</p>
      <ul>{points.map((p) => <li key={p}><Check size={16} /> {p}</li>)}</ul>
      {mine ? <p className="planMine">This is you</p> : children}
    </section>
  );
}

function Code({ onUse }) {
  const [typed, setTyped] = useState("");
  return (
    <form className="planCode" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onUse(typed); }}>
      <label htmlFor="planCode">Have a code?</label>
      <input id="planCode" className="input" value={typed} maxLength={24} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      <button type="submit" className="quietBtn">Use it</button>
    </form>
  );
}

/** Three plans. Everything to read is in all of them; what grows is how much you can ask. */
export default function Plans({ user, onUser, onSignIn, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(null); // a percentage somebody typed a code for
  const [thanks, setThanks] = useState("");
  const load = () => api.plans().then((res) => setData(res.data)).catch(() => setError("Could not load the plans. Please try again."));
  useEffect(() => { load(); }, []);

  const act = async (work) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(problem(e));
      if (e?.response?.data?.changed) load(); // the page showed an old price
    } finally {
      setBusy(false);
    }
  };

  const pro = user?.plan === "pro";
  // Whichever is better for the reader, as at checkout.
  const offer = [data?.sale, code].filter(Boolean).sort((a, b) => b.percent - a.percent)[0];
  const price = offer ? offer.price : data?.price_inr;
  const applyCode = (typed) => act(async () => {
    setThanks("");
    const res = await api.useCode(typed);
    if (res.data.user) {
      onUser?.(res.data.user);
      setThanks(`${res.data.offer.gift_days} days of Pro are yours. Enjoy them.`);
      await load();
    } else setCode(res.data.offer);
  });
  const buy = () => act(async () => { window.location.assign((await api.checkout(price, offer?.code)).data.url); });
  const councils = (tier) => (data.councils?.[tier] === false ? [] : ["Councils and the full Sabha"]);
  return (
    <Room
      title="Plans" sanskrit="योजना" label="Plans" art="vamana" focus="50% 40%" onClose={onClose}
      subtitle="Every story, map, legend and book is open to everyone. A plan only changes how much you can ask."
    >
      {error && <p className="authError" role="alert">{error}</p>}
      {thanks && <p className="settingOk" role="status">{thanks}</p>}
      {data && (
        <>
          {data.mine && <UsageMeter usage={data.mine.usage} />}
          <div className="plans">
            <Plan name="Guest" price="Free" line="No account needed." mine={!user}
              points={[`${data.guest_limit} questions to try it`, "The whole library, map and legends", "Every guide and character", ...councils("guest")]} />
            <Plan name="Member" price="Free" line="For as long as you like." mine={user && !pro}
              points={[`${data.member_daily} credits every day`, "Conversations and saved answers kept for you", ...councils("member")]}>
              {!user && <button type="button" className="btnPrimary" onClick={onSignIn}>Make an account</button>}
            </Plan>
            <Plan name="Pro" price={<>
              {offer && <s aria-label={`Usually ₹${data.price_inr}`}>₹{data.price_inr}</s>} ₹{price} <small>a month, tax included</small>
              {offer && <small className="planOffer">{offer.percent}% off for as long as you stay{offer.until && `, if you join by ${day(offer.until)}`}</small>}
            </>} line="For daily readers and students." mine={pro} best
              points={[`${data.pro_monthly.toLocaleString()} credits every month`, "Choose the model for each question", "Follows much longer conversations", ...councils("pro"), ...(data.pro_ads ? [] : ["Never any advertisements"])]}>
              {data.can_buy ? (
                <button type="button" className="btnPrimary" disabled={busy} onClick={() => (user ? buy() : onSignIn())}>
                  {busy ? "Opening the payment page…" : "Become Pro"}
                </button>
              ) : (
                <p className="planSoon">Not on sale yet. We'll open it here soon.</p>
              )}
            </Plan>
          </div>
          {user && <Code onUse={applyCode} />}
          {pro && (
            <p className="roomNote">
              Pro until {day(data.mine.until)}.{" "}
              {data.mine.renews && <button type="button" className="quietBtn" disabled={busy} onClick={() => act(async () => { await api.cancelPlan(); await load(); })}>Stop the renewal</button>}
            </p>
          )}

          <h3 className="roomHeading">What a credit is</h3>
          <p className="roomNote">
            One plain answer costs one credit. Asking several guides at once takes more work, so it costs more. An answer that fails
            costs nothing, and neither does one we already had ready.
          </p>
          <table className="creditTable">
            <tbody>
              <tr><th>One guide or character</th><td>1</td></tr>
              <tr><th>Council of three</th><td>{data.modes.council}</td></tr>
              <tr><th>Full Sabha of five</th><td>{data.modes.sabha}</td></tr>
              {data.choices.filter((c) => c.credits > 1).map((c) => <tr key={c.id}><th>{c.name} model, with Pro: {c.blurb.toLowerCase()}</th><td>× {c.credits}</td></tr>)}
            </tbody>
          </table>
          <p className="roomNote">Payment happens on Razorpay's own page, so your card details never reach us. You can stop at any time and keep what you've paid for.</p>
        </>
      )}
    </Room>
  );
}
