import React, { useCallback, useEffect, useRef, useState } from "react";
import { Flame, Play } from "lucide-react";
import Room from "./Room";
import { Mandala } from "./DivineAmbience";
import { Credit, Picture } from "./pictures";
import { CHANTS } from "./chants";
import { makeTanpura } from "./tanpura";

const STREAK_KEY = "ramayana_helpbot_aura_streak";

// The reader's own day. toISOString() is UTC, which would put a dawn sitting in India on the day before.
export const dayStr = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

function todayStr() {
  return dayStr(new Date());
}

function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayStr(d);
}

function loadStreak() {
  try {
    const raw = JSON.parse(localStorage.getItem(STREAK_KEY) || "null");
    if (!raw) return { lastDate: null, streak: 0 };
    // A streak only still "counts" as live if the last session was today or yesterday.
    if (raw.lastDate !== todayStr() && raw.lastDate !== yesterdayStr()) {
      return { lastDate: raw.lastDate, streak: 0 };
    }
    return raw;
  } catch {
    return { lastDate: null, streak: 0 };
  }
}

function recordSessionCompleted() {
  const current = loadStreak();
  const today = todayStr();
  if (current.lastDate === today) return current; // already logged today
  const next = { lastDate: today, streak: current.lastDate === yesterdayStr() ? current.streak + 1 : 1 };
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(next));
  } catch {
    // Storage is off: the sitting still counts on this page.
  }
  return next;
}

function fmt(sec) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

const CLOSING_SEC = 6; // the voice sinks away over the last seconds
const TANPURA = [
  { id: "off", label: "Off", level: 0 },
  { id: "soft", label: "Soft", level: 0.07 },
  { id: "full", label: "Full", level: 0.15 },
];

/**
 * "Daily Aura Cleaning": an unbroken sitting of 5 to 30 minutes with one chant, or all of them in turn, over a
 * tanpura tuned to the voice. The streak is real (consecutive days, kept in localStorage). There is no
 * reminder: that would need push notifications, which this app doesn't have.
 */
export default function AuraCleaning({ onClose }) {
  const [durationMin, setDurationMin] = useState(10);
  const [choice, setChoice] = useState("all"); // "all" or a chant's id
  const [drone, setDrone] = useState("soft");
  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [chantId, setChantId] = useState(CHANTS[0].id);
  const [completed, setCompleted] = useState(false);
  const [trouble, setTrouble] = useState("");
  const [streak, setStreak] = useState(() => loadStreak());

  const audioRef = useRef(null);
  const tanpura = useRef(null);
  const repeatLeft = useRef(1);
  const endsAt = useRef(0);
  const fade = useRef(null);
  const sitting = useRef(false); // false as soon as a session ends, so that a late event can't start it again

  const chant = CHANTS.find((c) => c.id === chantId);

  const fadeTo = useCallback((to, seconds) => {
    const el = audioRef.current;
    if (!el) return;
    clearInterval(fade.current);
    const [from, began] = [el.volume, Date.now()];
    // An interval and not requestAnimationFrame, which stops while the tab is hidden and would leave the voice silent.
    fade.current = setInterval(() => {
      const t = Math.min(1, (Date.now() - began) / (seconds * 1000));
      el.volume = from + (to - from) * t;
      if (t === 1) clearInterval(fade.current);
    }, 40);
  }, []);

  const finish = useCallback((whole) => {
    sitting.current = false;
    clearInterval(fade.current);
    audioRef.current?.pause();
    tanpura.current?.level(0, whole ? 5 : 1);
    setRunning(false);
    if (whole) {
      tanpura.current?.bell();
      setCompleted(true);
      setStreak(recordSessionCompleted());
    }
  }, []);

  const play = useCallback(() => {
    const el = audioRef.current;
    el.volume = 0;
    fadeTo(1, 0.6);
    el.play()?.catch((error) => {
      // Pausing or changing the track interrupts play(); that is not a failure.
      if (error?.name === "AbortError" || !sitting.current) return;
      finish(false);
      setTrouble("The sound could not start. Check your connection, then press Begin again.");
    });
  }, [fadeTo, finish]);

  // The clock is read from the time the session ends, because browsers slow the ticks of a hidden tab.
  useEffect(() => {
    if (!running) return undefined;
    let closing = false;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= CLOSING_SEC && !closing) {
        closing = true;
        fadeTo(0, Math.max(0.5, left - 0.5));
      }
      if (left === 0) finish(true);
    };
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [running, fadeTo, finish]);

  // A new chant: the element has its new source by now.
  useEffect(() => {
    if (!running) return;
    play();
    tanpura.current?.tune(chant.sa, chant.pa);
    if (navigator.mediaSession && window.MediaMetadata) {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: chant.title, artist: "Grantha, Daily Aura Cleaning" });
    }
  }, [chant, running, play]);

  useEffect(() => {
    if (running) tanpura.current?.level(TANPURA.find((t) => t.id === drone).level);
  }, [drone, running]);

  useEffect(() => () => {
    sitting.current = false;
    clearInterval(fade.current);
    tanpura.current?.close();
    tanpura.current = null;
  }, []);

  const start = () => {
    const first = choice === "all" ? CHANTS[0] : CHANTS.find((c) => c.id === choice);
    // Made on the first press: browsers allow no sound before one.
    if (!tanpura.current) tanpura.current = makeTanpura();
    tanpura.current?.wake();
    tanpura.current?.bell();
    endsAt.current = Date.now() + durationMin * 60000;
    repeatLeft.current = first.repeat;
    sitting.current = true;
    setTrouble("");
    setCompleted(false);
    setRemainingSec(durationMin * 60);
    setChantId(first.id);
    setRunning(true);
  };

  const onTrackEnded = () => {
    if (!sitting.current) return;
    repeatLeft.current -= 1;
    if (choice !== "all" || repeatLeft.current > 0) {
      // The same mantra again, in place, as in japa.
      audioRef.current.currentTime = 0;
      if (endsAt.current - Date.now() > CLOSING_SEC * 1000) play();
      else audioRef.current.play()?.catch(() => {}); // already sinking away: don't lift the voice again
      return;
    }
    const next = CHANTS[(CHANTS.indexOf(chant) + 1) % CHANTS.length];
    repeatLeft.current = next.repeat;
    setChantId(next.id);
  };

  const totalSec = durationMin * 60;
  const done = running ? (totalSec - remainingSec) / totalSec : completed ? 1 : 0;

  return (
    <Room
      title="Daily Aura Cleaning"
      sanskrit="नित्यजप"
      subtitle="An unbroken stretch of Sanskrit chanting, for a quiet home or a quiet mind."
      art="place:haridwar"
      focus="50% 45%"
      onClose={onClose}
    >
      <div className={"auraScene" + (running ? " running" : "")}>
        <Picture id="place:guptar-ghat" decorative />
        <div className="auraCentre">
          <div
            className="auraDial"
            style={{ "--done": done }}
            role="timer"
            aria-label={running ? `${fmt(remainingSec)} left` : `${durationMin} minutes`}
          >
            <Mandala />
            <span className="auraBreath" aria-hidden="true" />
            <span className="auraTime">{running ? fmt(remainingSec) : completed ? "ॐ" : `${durationMin}:00`}</span>
          </div>

          {running && (
            <>
              <p className="auraCue" aria-hidden="true"><span>Breathe in</span><span>Breathe out</span></p>
              <p className="auraChant" key={chant.id}><b>{chant.title}</b><span lang="sa">{chant.devanagari}</span></p>
              <button className="sceneBtn" onClick={() => finish(false)} type="button">End the session</button>
            </>
          )}
          {!running && (
            <>
              <p className="auraChant">
                <b>{completed ? "Session complete. जय सीताराम" : "Sit down, soften your eyes, and listen."}</b>
              </p>
              <div className="auraLengths" role="group" aria-label="Length of the session">
                {[5, 10, 15, 30].map((m) => (
                  <button key={m} type="button" className="sceneBtn" aria-pressed={m === durationMin} onClick={() => { setDurationMin(m); setCompleted(false); }}>
                    {m} min
                  </button>
                ))}
              </div>
              <button className="btnPrimary" onClick={start} type="button">
                <Play size={18} /> {completed ? "Sit again" : "Begin"}
              </button>
              {trouble && <p className="auraTrouble" role="alert">{trouble}</p>}
            </>
          )}
        </div>
        <Credit id="place:guptar-ghat" />
      </div>

      <div className="auraSound">
        <fieldset disabled={running}>
          <legend>Whose voice</legend>
          <div className="auraVoices">
            {[{ id: "all", title: "All of them, in turn", voice: "A change of voice every few minutes" }, ...CHANTS].map((c) => (
              <label key={c.id} className={"auraVoice" + (choice === c.id ? " active" : "")}>
                <input type="radio" name="aura-voice" value={c.id} checked={choice === c.id} onChange={() => setChoice(c.id)} />
                <span><b>{c.title}</b><small>{c.voice}</small></span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Tanpura beneath it</legend>
          <div className="auraDrone">
            {TANPURA.map((t) => (
              <label key={t.id} className={"auraVoice" + (drone === t.id ? " active" : "")}>
                <input type="radio" name="aura-drone" value={t.id} checked={drone === t.id} onChange={() => setDrone(t.id)} />
                <span><b>{t.label}</b></span>
              </label>
            ))}
          </div>
          <p>A drone tuned to each chant's own home note. You can change it while you sit.</p>
        </fieldset>
      </div>

      <p className="auraStreak">
        <Flame size={20} />
        {streak.streak > 0
          ? `${streak.streak} ${streak.streak === 1 ? "day" : "days"} in a row. ${streak.lastDate === todayStr() ? "Come back tomorrow" : "Sit today"} to keep the flame lit.`
          : "Finish one session today to light the flame, and come back tomorrow to keep it lit."}
      </p>
      <audio ref={audioRef} src={chant.src} preload="none" onEnded={onTrackEnded} />
      <p className="credit auraCredit">
        {CHANTS.map((c) => {
          const line = `${c.title}: ${c.attribution.replace(/( —|,) via Wikimedia Commons\. Remastered$/, "")}, ${c.license.replace(/ \(.*\)/, "")}. `;
          return c.source ? <a key={c.id} href={c.source} target="_blank" rel="noreferrer">{line}</a> : line;
        })}
        All from Wikimedia Commons. The recordings were cleaned and levelled for Grantha, and our copies of the{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA</a> ones carry the same licence.
      </p>
    </Room>
  );
}
