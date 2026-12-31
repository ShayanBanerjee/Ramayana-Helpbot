/**
 * A tanpura and a temple bell, made in the browser: no recording, nothing to download.
 *
 * Four strings are plucked in turn, for ever: the fifth below (or the home note, for Vedic chants, which
 * have no fifth), the home note twice, and the home note an octave down. Each chant has its own home note,
 * so the drone is tuned to the voice (`sa` in chants.js). One round is drawn once and looped, so it needs no
 * timers and keeps going in a background tab.
 */
const RATE = 22050;
const ROUND = 6.4; // seconds for the four strings

/** One round of the four strings, as samples between -1 and 1. The ring of the last strings wraps to the start, so it loops. */
export function drawRound(sa, pa) {
  const length = Math.round(RATE * ROUND);
  const out = new Float32Array(length);
  const strings = [pa ? sa * 0.75 : sa * 1.0015, sa, sa * 1.0022, sa / 2];
  strings.forEach((asked, s) => {
    // Whole cycles in a round, so that nothing clicks where the loop joins.
    const hz = Math.round(asked * ROUND) / ROUND;
    const from = Math.round((s * length) / 4);
    for (let h = 1; h <= 18 && h * hz < 5200; h++) {
      // The curved bridge makes the upper notes bloom after the pluck instead of dying first.
      const loud = (s === 3 ? 1.15 : 0.8) / h ** 0.95;
      const bloom = 0.03 + 0.045 * h;
      const dies = 5.2 / (1 + h * 0.13);
      // The sine and both fades are stepped along, not worked out afresh: 20 million samples, a twentieth of a second.
      const turn = (2 * Math.PI * h * hz) / RATE;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const [rising, falling] = [Math.exp(-1 / (RATE * bloom)), Math.exp(-1 / (RATE * dies))];
      let [x, y, rise, fall] = [1, 0, 1, loud];
      for (let i = 0, at = from; i < length * 2; i++) {
        out[at] += y * (1 - rise) * fall;
        [x, y] = [x * cos - y * sin, x * sin + y * cos];
        rise *= rising;
        fall *= falling;
        if (++at === length) at = 0;
      }
    }
  });
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  return out.map((v) => v / peak);
}

/** null where the browser has no Web Audio; the chants play without it. */
export function makeTanpura() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  const ctx = new Context();
  const out = ctx.createGain();
  out.gain.value = 0;
  const soft = ctx.createBiquadFilter();
  soft.type = "lowpass";
  soft.frequency.value = 2600;
  out.connect(soft).connect(ctx.destination);
  const rounds = new Map();
  let playing = null;

  const glide = (param, to, seconds) => {
    param.cancelScheduledValues(ctx.currentTime);
    param.setValueAtTime(param.value, ctx.currentTime);
    param.linearRampToValueAtTime(to, ctx.currentTime + seconds);
  };

  return {
    /** Call from a press: browsers keep sound off until then. */
    wake: () => ctx.resume?.().catch(() => {}),
    tune(sa, pa) {
      const key = `${sa}${pa ? "p" : ""}`;
      if (playing?.key === key) return;
      if (!rounds.has(key)) {
        const samples = drawRound(sa, pa);
        const buffer = ctx.createBuffer(1, samples.length, RATE);
        buffer.copyToChannel(samples, 0);
        rounds.set(key, buffer);
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = rounds.get(key);
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(out);
      source.start();
      glide(gain.gain, 1, 2.5);
      const old = playing;
      if (old) {
        glide(old.gain.gain, 0, 2);
        old.source.stop(ctx.currentTime + 2.1);
      }
      playing = { key, source, gain };
    },
    level: (to, seconds = 2) => glide(out.gain, to, seconds),
    /** A small bronze bell: notes that don't quite agree, the high ones gone first. */
    bell() {
      for (const [ratio, loud, dies] of [[1, 0.09, 5], [2.01, 0.07, 3.6], [2.74, 0.045, 2.4], [4.07, 0.03, 1.5], [5.4, 0.018, 0.9]]) {
        const tone = ctx.createOscillator();
        const gain = ctx.createGain();
        tone.frequency.value = 392 * ratio;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(loud, ctx.currentTime + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dies);
        tone.connect(gain).connect(ctx.destination);
        tone.start();
        tone.stop(ctx.currentTime + dies);
      }
    },
    close: () => ctx.close?.().catch(() => {}),
  };
}
