import React, { useEffect, useState } from "react";
import { Download, Moon, Sun, SunMoon } from "lucide-react";
import api from "./api";
import problem from "./problem";
import Room from "./Room";
import { PasswordInput } from "./AuthScreen";
import { UsageMeter } from "./Plans";
import { PROVIDERS } from "./ProviderMarks";

const when = (iso) => new Date(iso + "Z").toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Switch({ label, help, on, onChange, disabled }) {
  return (
    <button type="button" className="settingRow" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <span><b>{label}</b>{help && <small>{help}</small>}</span>
      <span className={"switchTrack" + (on ? " on" : "")} aria-hidden="true" />
    </button>
  );
}

function Choice({ label, help, value, options, onChange }) {
  return (
    <div className="settingRow">
      <span><b>{label}</b>{help && <small>{help}</small>}</span>
      <span className="segmented">
        {options.map(([id, text, Icon]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{Icon && <Icon size={15} />} {text}</button>
        ))}
      </span>
    </div>
  );
}

function Look({ look, onLook }) {
  return (
    <section>
      <Choice
        label="Theme" value={look.theme} onChange={(theme) => onLook({ theme })}
        options={[["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "My device", SunMoon]]}
      />
      <Choice label="Size of answers" value={look.textSize} onChange={(textSize) => onLook({ textSize })} options={[["normal", "Normal"], ["large", "Large"]]} />
      <Switch label="Manuscript mode" help="Palm leaf and teak, like an old library." on={look.manuscript} onChange={(manuscript) => onLook({ manuscript })} />
      <Switch label="Keep things still" help="No drifting petals, embers or movement. Also kinder to a battery." on={look.calm} onChange={(calm) => onLook({ calm })} />
      <label className="settingRow">
        <span><b>Background softness</b><small>{Math.round(look.veil * 100)}%</small></span>
        <input className="opacitySlider" type="range" min="0" max="1" step="0.05" value={look.veil} onChange={(e) => onLook({ veil: parseFloat(e.target.value) })} />
      </label>
    </section>
  );
}

/** A form of one job: it says what happened, right where it happened. */
function useAction() {
  const [state, setState] = useState({ busy: false, ok: "", bad: "" });
  const run = async (work, done) => {
    setState({ busy: true, ok: "", bad: "" });
    try {
      await work();
      setState({ busy: false, ok: done || "", bad: "" });
      return true;
    } catch (error) {
      setState({ busy: false, ok: "", bad: problem(error) });
      return false;
    }
  };
  const note = (state.bad || state.ok) && <p className={state.bad ? "authError" : "settingOk"} role="status">{state.bad || state.ok}</p>;
  return [run, note, state.busy];
}

function Profile({ user, onUser }) {
  const [name, setName] = useState(user.name);
  const [run, note, busy] = useAction();
  return (
    <section>
      <form className="settingForm" onSubmit={(e) => { e.preventDefault(); run(async () => onUser((await api.updateMe({ name })).data.user), "Saved."); }}>
        <label>Your name<input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        <label>Your email<input className="input" value={user.email} readOnly /></label>
        {note}
        <button type="submit" className="btnPrimary" disabled={busy || !name.trim() || name === user.name}>Save</button>
      </form>
    </section>
  );
}

function Security({ user, onUser, providers }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [signIns, setSignIns] = useState(null);
  const [runPassword, passwordNote, passwordBusy] = useAction();
  const [run, note, busy] = useAction();

  useEffect(() => {
    api.activity().then((res) => setSignIns(res.data.sign_ins)).catch(() => setSignIns([]));
  }, []);

  return (
    <section>
      <h3 className="settingHead">Ways to sign in</h3>
      {PROVIDERS.filter((p) => providers[p.id] || user.identities.includes(p.id)).map(({ id, name, Mark }) => (
        <div key={id} className="settingRow">
          <span><b className="withMark"><Mark /> {name}</b><small>{user.identities.includes(id) ? "Connected" : "Not connected"}</small></span>
          {user.identities.includes(id) ? (
            <button type="button" className="quietBtn" disabled={busy} onClick={() => run(async () => onUser((await api.disconnect(id)).data.user))}>Disconnect</button>
          ) : (
            <a className="quietBtn" href={api.providerUrl(id, { link: true })}>Connect</a>
          )}
        </div>
      ))}
      {note}

      {user.managed_in_env ? (
        <p className="roomNote">This account's password is the SUPERUSER_PASSWORD line in backend/.env. Change it there; it takes effect at the next sign-in.</p>
      ) : (
        <form
          className="settingForm"
          onSubmit={async (e) => {
            e.preventDefault();
            const saved = await runPassword(async () => onUser((await api.changePassword(current, password)).data.user), "Saved. Every other device has been signed out.");
            if (saved) {
              setCurrent("");
              setPassword("");
            }
          }}
        >
          {user.has_password && <label>Current password<PasswordInput value={current} onChange={setCurrent} placeholder="" autoComplete="current-password" /></label>}
          <label>{user.has_password ? "New password" : "Set a password"}<PasswordInput value={password} onChange={setPassword} placeholder="At least 8 characters" autoComplete="new-password" /></label>
          {passwordNote}
          <button type="submit" className="btnPrimary" disabled={passwordBusy || password.length < 8}>Change password</button>
        </form>
      )}

      <h3 className="settingHead">Recent sign-ins</h3>
      <p className="roomNote">If one of these wasn't you, change your password. That signs out every other device.</p>
      <ul className="signIns">
        {signIns?.map((s) => <li key={s.time}><b>{s.device}</b><span>{when(s.time)}, network {s.network}</span></li>)}
      </ul>
      <button type="button" className="quietBtn" disabled={busy} onClick={() => run(() => api.logoutEverywhere(), "Done. Only this device is signed in.")}>
        Sign out everywhere else
      </button>
    </section>
  );
}

function YourData({ user, onDeleted }) {
  const [sure, setSure] = useState(false);
  const [proof, setProof] = useState("");
  const [run, note, busy] = useAction();
  return (
    <section>
      <div className="settingRow">
        <span><b>Take a copy</b><small>Your account, conversations, sign-ins and payments, in one file.</small></span>
        <a className="quietBtn withIcon" href={api.exportUrl} download><Download size={16} /> Download</a>
      </div>
      <div className="settingRow">
        <span><b>Delete my account</b><small>Everything you wrote goes with it, and a running subscription ends. This can't be undone.</small></span>
        <button type="button" className="quietBtn danger" onClick={() => setSure(!sure)}>{sure ? "Keep my account" : "Delete"}</button>
      </div>
      {sure && (
        <form
          className="settingForm"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api.deleteMe(user.has_password ? { password: proof } : { email: proof }))) onDeleted();
          }}
        >
          {user.has_password
            ? <label>Your password, to be sure<PasswordInput value={proof} onChange={setProof} placeholder="" autoComplete="current-password" /></label>
            : <label>Type {user.email} to be sure<input className="input" value={proof} onChange={(e) => setProof(e.target.value)} /></label>}
          {note}
          <button type="submit" className="btnPrimary danger" disabled={busy || !proof}>Delete everything</button>
        </form>
      )}
      <p className="roomNote">What we keep and why is in our <a href="/privacy.html" target="_blank">privacy notes</a>.</p>
    </section>
  );
}

/** Settings: how it looks for everyone, and the account for those who have one. */
export default function Settings({ initial, user, usage, providers = {}, look, onLook, onUser, onDeleted, onOpen, onClose }) {
  const [tab, setTab] = useState(initial || (user ? "profile" : "look"));
  const tabs = [
    ...(user ? [{ id: "profile", label: "You" }, { id: "security", label: "Sign-in and security" }] : []),
    { id: "look", label: "Look and reading" },
    ...(user ? [{ id: "data", label: "Your data" }] : []),
  ];
  return (
    <Room
      title="Settings" sanskrit="व्यवस्था" subtitle={user ? `Signed in as ${user.email}` : "How Grantha looks and moves on this device."}
      label="Settings" art="hermitage" focus="50% 35%" tabs={tabs} tab={tab} onTab={setTab} top={tab} className="settingsRoom" onClose={onClose}
    >
      {tab === "look" && <Look look={look} onLook={onLook} />}
      {tab === "profile" && (
        <>
          <Profile user={user} onUser={onUser} />
          {usage && (
            <div className="settingPlan">
              <UsageMeter usage={usage} />
              <button type="button" className="quietBtn" onClick={() => onOpen({ plans: true })}>See the plans</button>
            </div>
          )}
        </>
      )}
      {tab === "security" && <Security user={user} onUser={onUser} providers={providers} />}
      {tab === "data" && <YourData user={user} onDeleted={onDeleted} />}
    </Room>
  );
}
