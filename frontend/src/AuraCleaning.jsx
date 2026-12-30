import React, { useEffect, useRef, useState } from "react";
import { Flame, Play } from "lucide-react";
import Room from "./Room";
import { Mandala } from "./DivineAmbience";
import { Credit, Picture } from "./pictures";
import { CHANTS } from "./chants";

const STREAK_KEY = "ramayana_helpbot_aura_streak";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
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
  localStorage.setItem(STREAK_KEY, JSON.stringify(next));
  return next;
}

function fmt(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * "Daily Aura Cleaning" — an uninterrupted, looping playback session through
 * the CHANTS playlist for a chosen 10/15 minute duration, meant for a quiet
 * daily listening practice. The streak counter is real (localStorage-backed,
 * counts consecutive calendar days a session was completed) — there is no
 * background/OS-level daily reminder here, since that needs push/service-
 * worker infrastructure this app doesn't have; the honest mechanism for
 * "daily" is simply that returning and finishing a session each day keeps
 * the streak alive.
 */
export default function AuraCleaning({ onClose }) {
  const [durationMin, setDurationMin] = useState(10);
  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(durationMin * 60);
  const [chantIdx, setChantIdx] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [streak, setStreak] = useState(() => loadStreak());

  const audioRef = useRef(null);
  const tickRef = useRef(null);
  const repeatLeftRef = useRef(CHANTS[0].repeat);
  const fadeRef = useRef(null);

  // A quick fade-in on every (re)start, in place of an abrupt attack —
  // meaningfully smoother for a meditative listening session, especially
  // across the frequent in-place repeats of the short mantras.
  const fadeIn = () => {
    const el = audioRef.current;
    if (!el) return;
    cancelAnimationFrame(fadeRef.current);
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 350);
      el.volume = t;
      if (t < 1) fadeRef.current = requestAnimationFrame(step);
    };
    el.volume = 0;
    fadeRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (!running) return;
    tickRef.current = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(tickRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(tickRef.current);
  }, [running]);

  useEffect(() => {
    if (running && remainingSec === 0) {
      audioRef.current?.pause();
      setRunning(false);
      setCompleted(true);
      setStreak(recordSessionCompleted());
    }
  }, [remainingSec, running]);

  useEffect(() => {
    if (running) {
      audioRef.current?.play().catch(() => {});
      fadeIn();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chantIdx, running]);

  const start = () => {
    setCompleted(false);
    setRemainingSec(durationMin * 60);
    setChantIdx(0);
    repeatLeftRef.current = CHANTS[0].repeat;
    setRunning(true);
    requestAnimationFrame(() => {
      audioRef.current?.play().catch(() => {});
      fadeIn();
    });
  };

  const stop = () => {
    setRunning(false);
    audioRef.current?.pause();
    cancelAnimationFrame(fadeRef.current);
  };

  const onTrackEnded = () => {
    repeatLeftRef.current -= 1;
    if (repeatLeftRef.current > 0) {
      // Same mantra again, in place — a short japa-style repetition rather
      // than jumping straight to a different chant.
      const el = audioRef.current;
      if (el) {
        el.currentTime = 0;
        el.play().catch(() => {});
        fadeIn();
      }
      return;
    }
    setChantIdx((i) => {
      const next = (i + 1) % CHANTS.length;
      repeatLeftRef.current = CHANTS[next].repeat;
      return next;
    });
  };

  const chant = CHANTS[chantIdx];
  const totalSec = durationMin * 60;
  const done = running || completed ? (totalSec - remainingSec) / totalSec : 0;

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
              <p className="auraChant"><b>{chant.title}</b><span lang="sa">{chant.devanagari}</span></p>
              <button className="sceneBtn" onClick={stop} type="button">End the session</button>
            </>
          )}
          {!running && (
            <>
              <p className="auraChant">
                <b>{completed ? "Session complete. जय सीताराम" : "Sit down, soften your eyes, and listen."}</b>
              </p>
              <div className="auraLengths" role="group" aria-label="Length of the session">
                {[10, 15].map((m) => (
                  <button key={m} type="button" className="sceneBtn" aria-pressed={m === durationMin} onClick={() => setDurationMin(m)}>
                    {m} minutes
                  </button>
                ))}
              </div>
              <button className="btnPrimary" onClick={start} type="button">
                <Play size={18} /> {completed ? "Sit again" : "Begin"}
              </button>
            </>
          )}
        </div>
        <Credit id="place:guptar-ghat" />
      </div>
      <p className="auraStreak">
        <Flame size={20} />
        {streak.streak > 0
          ? `${streak.streak} ${streak.streak === 1 ? "day" : "days"} in a row. ${streak.lastDate === todayStr() ? "Come back tomorrow" : "Sit today"} to keep the flame lit.`
          : "Finish one session today to light the flame, and come back tomorrow to keep it lit."}
      </p>
      <audio ref={audioRef} src={chant.src} onEnded={onTrackEnded} />
    </Room>
  );
}
