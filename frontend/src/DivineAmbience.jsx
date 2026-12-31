import React, { useEffect, useRef } from "react";

/**
 * Embers rising as if from temple lamps, and a few petals falling, drawn on one canvas behind the app.
 * Decorative only: hidden from assistive tech, never drawn under reduced
 * motion, paused while the tab is hidden, and capped at 30fps.
 */
export function Embers() {
  const ref = useRef(null);

  useEffect(() => {
    if (!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext?.("2d");
    if (!ctx) return;

    let w, h, raf;
    let last = 0;
    let read = -Infinity;
    let rgb = "240,180,80";
    let petalRgb = "214,128,96";
    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : h + 12,
      r: 0.7 + Math.random() * 1.9,
      v: 9 + Math.random() * 20, // px per second
      sway: 8 + Math.random() * 20,
      phase: Math.random() * Math.PI * 2,
    });
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const petal = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -16,
      r: 4 + Math.random() * 4,
      v: 13 + Math.random() * 12,
      sway: 24 + Math.random() * 40,
      phase: Math.random() * Math.PI * 2,
    });
    const petals = Array.from({ length: Math.min(12, Math.round(w / 110)) }, () => petal(true));
    const embers = Array.from({ length: Math.min(46, Math.round(w / 28)) }, () => spawn(true));

    const draw = (t) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 33) return;
      const dt = Math.min((t - last) / 1000, 0.1);
      last = t;
      ctx.clearRect(0, 0, w, h);
      if (t - read > 1000) {
        read = t; // the theme can change, but not thirty times a second
        const style = getComputedStyle(document.documentElement);
        rgb = style.getPropertyValue("--ember-rgb").trim() || rgb;
        petalRgb = style.getPropertyValue("--petal-rgb").trim() || petalRgb;
      }
      for (const e of embers) {
        e.y -= e.v * dt;
        if (e.y < -12) Object.assign(e, spawn(false));
        const x = e.x + Math.sin(t / 1600 + e.phase) * e.sway;
        const glow = (0.35 + 0.3 * Math.sin(t / 700 + e.phase)) * Math.min(1, e.y / (h * 0.35));
        if (glow <= 0) continue;
        ctx.fillStyle = `rgba(${rgb},${glow * 0.22})`;
        ctx.beginPath();
        ctx.arc(x, e.y, e.r * 4, 0, 7);
        ctx.fill();
        ctx.fillStyle = `rgba(${rgb},${glow})`;
        ctx.beginPath();
        ctx.arc(x, e.y, e.r, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(${petalRgb},0.42)`;
      for (const p of petals) {
        p.y += p.v * dt;
        if (p.y > h + 16) Object.assign(p, petal(false));
        const turn = t / 2600 + p.phase;
        ctx.beginPath();
        // Seen edge-on as it turns over, the way a petal is.
        ctx.ellipse(p.x + Math.sin(t / 3400 + p.phase) * p.sway, p.y, p.r, p.r * (0.3 + 0.3 * Math.abs(Math.sin(turn))), turn, 0, 7);
        ctx.fill();
      }
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", start);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return <canvas ref={ref} className="embers" aria-hidden="true" />;
}

const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn((360 / n) * i, i));

/** A lotus mandala: three rings that turn against one another, very slowly. */
export function Mandala({ className = "" }) {
  return (
    <svg className={"mandala " + className} viewBox="-200 -200 400 400" aria-hidden="true" fill="none" stroke="currentColor">
      <g className="mandalaOuter">
        <circle r="196" strokeWidth="0.7" />
        <circle r="188" strokeWidth="0.4" strokeDasharray="1 5" />
        {ring(32, (a) => (
          <path key={a} transform={`rotate(${a})`} d="M0-186C9-174 11-162 0-150C-11-162-9-174 0-186Z" strokeWidth="0.7" />
        ))}
      </g>
      <g className="mandalaMiddle">
        <circle r="146" strokeWidth="0.5" />
        {ring(16, (a) => (
          <path key={a} transform={`rotate(${a})`} d="M0-144C22-126 24-104 0-84C-24-104-22-126 0-144Z" strokeWidth="0.8" />
        ))}
        {ring(16, (a) => (
          <circle key={a} transform={`rotate(${a + 11.25})`} cy="-134" r="2" fill="currentColor" stroke="none" />
        ))}
      </g>
      <g className="mandalaInner">
        <circle r="82" strokeWidth="0.6" />
        {ring(8, (a) => (
          <path key={a} transform={`rotate(${a})`} d="M0-80C20-64 20-46 0-32C-20-46-20-64 0-80Z" strokeWidth="0.9" />
        ))}
      </g>
    </svg>
  );
}
