import React, { useState } from "react";
import { AlertTriangle, Eye, EyeOff } from "lucide-react";
import api from "./api";
import problem from "./problem";
import Logo from "./Logo";
import { PROVIDERS } from "./ProviderMarks";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function PasswordInput({ value, onChange, placeholder = "Password", autoComplete }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="passwordField">
      <input
        className="input authInput" placeholder={placeholder} type={shown ? "text" : "password"} maxLength={128}
        value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete}
      />
      <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide the password" : "Show the password"} aria-pressed={shown}>
        {shown ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </span>
  );
}

/**
 * Signing in and signing up. With `resetToken` (from a one-time link) it asks for a new password
 * instead. `providers` says which of Google and Facebook are set up; the others are not shown.
 */
export default function AuthScreen({
  onAuthed, gateReason, onCancel, guestLimit = 5, memberDaily = 20, providers = {}, notice = "", resetToken = null, signupsOpen = true,
}) {
  const [mode, setMode] = useState(resetToken ? "reset" : gateReason === "login" || !signupsOpen ? "login" : gateReason ? "signup" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState(notice);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);

  const switchTo = (next) => {
    setMode(next);
    setError("");
    setForgot(false);
  };

  const validate = () => {
    if (mode === "signup" && name.trim().length < 2) return "Enter your name.";
    if (mode !== "reset" && !EMAIL_RE.test(email.trim())) return "Enter a valid email address.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    return "";
  };

  const submit = async (e) => {
    e.preventDefault();
    const v = validate();
    setError(v);
    if (v) return;
    setBusy(true);
    try {
      const res = mode === "reset" ? await api.resetPassword(resetToken, password)
        : mode === "signup" ? await api.signup(name.trim(), email.trim(), password, remember)
          : await api.login(email.trim(), password, remember);
      onAuthed(res.data.user);
    } catch (err) {
      setError(problem(err));
    } finally {
      setBusy(false);
    }
  };

  const available = PROVIDERS.filter((p) => providers[p.id]);
  return (
    <>
      <div className="bgArt" />
      <div className="bgVeil" style={{ opacity: 0.62 }} />

      <div className="authWrap">
        <div className="authCard">
          <Logo size={80} />
          <h1 className="landingTitle">{mode === "reset" ? "Choose a new password" : mode === "signup" ? "Come and sit with us" : "Welcome back"}</h1>
          <p className="landingSubtitle">
            {mode === "reset"
              ? "It will sign you out everywhere else, just in case."
              : mode === "signup"
                ? `A free account gives you ${memberDaily} credits every day, and keeps your conversations.`
                : "Your conversations and saved answers are where you left them."}
          </p>

          {gateReason === "forced" && (
            <p className="gateBanner">
              You've used all {guestLimit} free questions as a guest. Sign in to keep chatting — this
              conversation will be saved to your account.
            </p>
          )}

          {mode !== "reset" && signupsOpen && (
            <div className="authTabs">
              <button type="button" className={"authTab" + (mode === "login" ? " active" : "")} aria-pressed={mode === "login"} onClick={() => switchTo("login")}>
                Log in
              </button>
              <button type="button" className={"authTab" + (mode === "signup" ? " active" : "")} aria-pressed={mode === "signup"} onClick={() => switchTo("signup")}>
                Sign up
              </button>
            </div>
          )}

          {mode !== "reset" && available.length > 0 && (
            <>
              <div className="oauthRow">
                {available.map(({ id, name: label, Mark }) => (
                  <a key={id} className="oauthBtn" href={api.providerUrl(id, { remember })}>
                    <Mark /> Continue with {label}
                  </a>
                ))}
              </div>
              <div className="authDivider"><span>or with your email</span></div>
            </>
          )}

          <form className="authForm" onSubmit={submit}>
            {mode === "signup" && (
              <input className="input authInput" placeholder="Full name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            )}
            {mode !== "reset" && (
              <input className="input authInput" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            )}
            <PasswordInput
              value={password} onChange={setPassword} placeholder={mode === "reset" ? "New password" : "Password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />

            {mode !== "reset" && (
              <div className="authOptions">
                <label>
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  Remember me for 30 days
                </label>
                {mode === "login" && <button type="button" className="authSwitchLink" onClick={() => setForgot(!forgot)}>Forgot it?</button>}
              </div>
            )}
            {remember && mode !== "reset" && <p className="authHint">On a shared computer, leave this off.</p>}
            {forgot && (
              <p className="authHint">
                {available.length > 0 && `If your email is a ${available.map((p) => p.name).join(" or ")} account, continue with that button. Otherwise `}
                {available.length > 0 ? "write" : "Write"} to us from the Contact page and we'll send you a one-time link.
              </p>
            )}

            {error && <p className="authError" role="alert"><AlertTriangle size={14} /> {error}</p>}

            <button className="btnPrimary" type="submit" disabled={busy} data-testid="authSubmit">
              {busy ? "Please wait…" : mode === "reset" ? "Save and sign in" : mode === "signup" ? "Create account" : "Log in"}
            </button>
          </form>

          {mode === "signup" && (
            <p className="authHint">
              By joining you agree to our <a href="/terms.html" target="_blank">terms</a> and <a href="/privacy.html" target="_blank">privacy notes</a>.
            </p>
          )}

          {onCancel && (
            <button type="button" className="authCancelLink" onClick={onCancel}>
              {mode === "reset" ? "Not now" : "Continue as guest"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
