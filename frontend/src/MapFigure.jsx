import React, { useEffect, useRef, useState } from "react";
import { MAP_H, MAP_W, at, layNames, placeById } from "./sacredGeography";

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** The part of the map that holds every stop, as { x, y, w, h } in map units, no wider or taller than reads well. */
export function frameFor(points) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  let w = Math.max(Math.max(...xs) - Math.min(...xs) + 190, 300);
  let h = Math.max(Math.max(...ys) - Math.min(...ys) + 130, 230);
  w = Math.min(MAP_W, Math.max(w, h * 0.8));
  h = Math.min(MAP_H, Math.max(h, w * 0.62));
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return { x: clamp(cx - w / 2, 0, MAP_W - w), y: clamp(cy - h / 2, 0, MAP_H - h), w, h };
}

/** A journey drawn on the painted map, its stops numbered, with what happened at each written below. */
export default function MapFigure({ rows }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const measure = () => ref.current?.clientWidth && setWidth(ref.current.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);

  const stops = rows.map((r) => ({ place: placeById(r.label), note: r.note })).filter((s) => s.place);
  if (!stops.length) return <div ref={ref} />;

  const view = frameFor(stops.map((s) => at(s.place)));
  const unit = view.w / width; // one screen pixel, in map units
  const pins = [];
  for (const [i, s] of stops.entries()) {
    const pos = at(s.place);
    const same = pins.find((p) => p.id === s.place.id);
    if (same) same.numbers.push(i + 1); // the road came back here
    else {
      const [nx, ny] = s.place.nudge || [0, 0];
      pins.push({ id: s.place.id, name: s.place.name, side: s.place.side || "right", major: s.place.major, numbers: [i + 1], x: pos.x + nx * unit, y: pos.y + ny * unit });
    }
  }
  const sides = layNames(pins.map((p) => ({ ...p, r: 12, x: (p.x - view.x) / unit, y: (p.y - view.y) / unit })), width);
  const where = (s) => pins.find((p) => p.id === s.place.id);
  const road = stops.slice(1).map((s, i) => {
    const [a, b] = [where(stops[i]), where(s)];
    const lean = (i % 2 ? -1 : 1) * 0.12;
    return `M${a.x} ${a.y}Q${(a.x + b.x) / 2 + (b.y - a.y) * lean} ${(a.y + b.y) / 2 - (b.x - a.x) * lean} ${b.x} ${b.y}`;
  });

  return (
    <>
      <div className="mapSketch" ref={ref}>
        <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label={`Map with ${pins.map((p) => p.name).join(", ")}`}>
          <image href="/sacred-map.jpg" width={MAP_W} height={MAP_H} preserveAspectRatio="none" />
          {road.map((d, i) => (
            <path key={i} d={d} pathLength="1" strokeWidth={3 * unit} style={{ animationDelay: `${i * 260}ms` }} />
          ))}
          {pins.map((p) => (
            <g key={p.id}>
              <circle cx={p.x} cy={p.y} r={12 * unit} strokeWidth={2 * unit} />
              <text className="n" x={p.x} y={p.y + 4.6 * unit} fontSize={13 * unit}>{p.numbers[0]}</text>
              {sides[p.id] && (
                <text
                  className="name"
                  x={p.x + (sides[p.id] === "right" ? 17 : -17) * unit}
                  y={p.y + 5 * unit}
                  fontSize={14 * unit}
                  strokeWidth={4 * unit}
                  textAnchor={sides[p.id] === "right" ? "start" : "end"}
                >
                  {p.name}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <ol className="mapStops">
        {stops.map((s, i) => (
          <li key={i}><b>{s.place.name}</b>{s.note && <span>{s.note}</span>}</li>
        ))}
      </ol>
      <p className="figureNote">Where these places lie today is a matter of tradition. The lines join the stops and do not trace a road.</p>
    </>
  );
}
