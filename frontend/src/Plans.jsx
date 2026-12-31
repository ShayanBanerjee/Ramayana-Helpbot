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

/** Three plans. Everything to read is in all of them; what grows is how much you can ask. */
export default function Plans({ user, onSignIn, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => api.plans().then((res) => setData(res.data)).catch(() => setError("Could not load the plans. Please try again."));
  useEffect(() => { load(); }, []);

  const act = async (work) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  };

  const pro = user?.plan === "pro";
  return (
    <Room
      title="Plans" sanskrit="योजना" label="Plans" art="vamana" focus="50% 40%" onClose={onClose}
      subtitle="Every story, map, legend and book is open to everyone. A plan only changes how much you can ask."
    >
      {error && <p className="authError" role="alert">{error}</p>}
      {data && (
        <>
          {data.mine && <UsageMeter usage={data.mine.usage} />}
          <div className="plans">
            <Plan name="Guest" price="Free" line="No account needed." mine={!user}
              points={[`${data.guest_limit} questions to try it`, "The whole library, map and legends", "Every guide and character"]} />
            <Plan name="Member" price="Free" line="For as long as you like." mine={user && !pro}
              points={[`${data.member_daily} credits every day`, "Conversations and saved answers kept for you", "Councils and the full Sabha"]}>
              {!user && <button type="button" className="btnPrimary" onClick={onSignIn}>Make an account</button>}
            </Plan>
            <Plan name="Pro" price={<>₹{data.price_inr} <small>a month, tax included</small></>} line="For daily readers and students." mine={pro} best
              points={[`${data.pro_monthly.toLocaleString()} credits every month`, "Choose the model for each question", "Follows much longer conversations", "Never any advertisements"]}>
              {data.can_buy ? (
                <button type="button" className="btnPrimary" disabled={busy} onClick={() => (user ? act(async () => { window.location.assign((await api.checkout()).data.url); }) : onSignIn())}>
                  {busy ? "Opening the payment page…" : "Become Pro"}
                </button>
              ) : (
                <p className="planSoon">Not on sale yet. We'll open it here soon.</p>
              )}
            </Plan>
          </div>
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
