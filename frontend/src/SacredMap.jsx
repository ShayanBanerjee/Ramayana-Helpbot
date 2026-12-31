import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Maximize2, Minus, Pause, Play, Plus } from "lucide-react";
import Room from "./Room";
import RIVERS from "./mapRivers.json";
import { Credit, Picture, picture } from "./pictures";
import { legendAt } from "./legendsData";
import { MAP_H, MAP_W, PLACE_GROUPS, SACRED_PLACES, at, kmBetween, placeById, placesIn } from "./sacredGeography";

const ROAD = placesIn("road");
const MAX_ZOOM = 9;
const NEAR = 2.6; // how close the map comes to a place, unless its group says otherwise
const STOP_MS = 9000; // how long the journey rests at each place
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// The names a map needs before it feels like a map.
const LETTERING = [
  { text: "Himalaya", lat: 29.3, lon: 84.6, turn: 21, size: 30, land: true },
  { text: "Western Sea", lat: 14.2, lon: 69.9, turn: 0, size: 34 },
  { text: "Eastern Sea", lat: 14.2, lon: 87.6, turn: 0, size: 34 },
  { text: "Ganga", lat: 25.95, lon: 86.7, turn: 0, size: 15, river: true },
  { text: "Narmada", lat: 23.15, lon: 77.9, turn: -13, size: 15, river: true },
  { text: "Godavari", lat: 19.35, lon: 76.6, turn: 6, size: 15, river: true },
  { text: "Kaveri", lat: 11.45, lon: 78.05, turn: 0, size: 15, river: true },
];

// The old countries, roughly where the epics put them. Regions, not borders.
const REALMS = [
  { text: "Kosala", lat: 27.35, lon: 81.3 },
  { text: "Videha", lat: 26.2, lon: 85.4 },
  { text: "Magadha", lat: 24.75, lon: 85.6 },
  { text: "Vanga", lat: 24.45, lon: 90.1 },
  { text: "Kamarupa", lat: 26.65, lon: 90.6 },
  { text: "Kalinga", lat: 20.6, lon: 84.6 },
  { text: "Kuru", lat: 29.35, lon: 76.4 },
  { text: "Avanti", lat: 22.6, lon: 75.3 },
  { text: "Vidarbha", lat: 20.7, lon: 77.9 },
  { text: "Dandaka", lat: 18.75, lon: 80.6 },
  { text: "Kishkindha", lat: 14.55, lon: 76.2 },
];

// A gentle curve from stop to stop, leaning alternately, like a road drawn by hand.
const SEGMENTS = ROAD.slice(1).map((place, i) => {
  const a = at(ROAD[i]);
  const b = at(place);
  const lean = (i % 2 ? -1 : 1) * 0.13;
  const cx = (a.x + b.x) / 2 + (b.y - a.y) * lean;
  const cy = (a.y + b.y) / 2 - (b.x - a.x) * lean;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
});

/**
 * Which names can be written, and on which side of their pins, without covering a pin or another
 * name. The chosen place goes first, then the major ones. A name that finds no room is left for
 * hover and for a closer view. `pins` are { id, name, side, major, active, r, x, y } in frame pixels.
 */
export function layNames(pins, width) {
  const taken = pins.map((p) => ({ id: p.id, l: p.x - p.r, r: p.x + p.r, t: p.y - p.r, b: p.y + p.r }));
  const sides = {};
  const rank = (p) => (p.active ? 0 : p.major ? 1 : 2);
  for (const p of [...pins].sort((a, b) => rank(a) - rank(b))) {
    const long = p.name.length * 8 + 16;
    const free = (side) => {
      const l = side === "right" ? p.x + p.r + 5 : p.x - p.r - 5 - long;
      const box = { id: p.id, l, r: l + long, t: p.y - 13, b: p.y + 13 };
      // Off the frame counts as no room, unless the pin itself is out of sight.
      if (p.x > 0 && p.x < width && (box.l < 0 || box.r > width)) return null;
      return taken.some((o) => o.id !== p.id && box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t) ? null : box;
    };
    const side = [p.side, p.side === "right" ? "left" : "right"].find(free);
    if (side) {
      sides[p.id] = side;
      taken.push(free(side));
    }
  }
  return sides;
}

/**
 * The map itself. The view is { x, y, z }: a point on the map (in its 1000-wide units) held at the
 * middle of the frame, and a zoom. A new `active` place flies the view there; dragging, pinching,
 * the buttons and ctrl+wheel move it freely. Markers and lines divide their size by the zoom.
 */
function MapView({ group, active, onPick }) {
  const frameRef = useRef(null);
  const pointers = useRef(new Map());
  const [size, setSize] = useState({ w: 560, h: 700 });
  const [view, setView] = useState({ x: MAP_W / 2, y: MAP_H / 2, z: 1 });
  const [free, setFree] = useState(false); // being moved by hand: no easing

  useEffect(() => {
    const frame = frameRef.current;
    const measure = () => frame.clientWidth && setSize({ w: frame.clientWidth, h: frame.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(frame);
    return () => watch.disconnect();
  }, []);

  // At zoom 1 the whole map just covers the frame.
  const base = Math.max(size.w / MAP_W, size.h / MAP_H);
  const settle = (v) => {
    const z = clamp(v.z, 1, MAX_ZOOM);
    const halfW = size.w / 2 / (base * z);
    const halfH = size.h / 2 / (base * z);
    return { z, x: clamp(v.x, halfW, MAP_W - halfW), y: clamp(v.y, halfH, MAP_H - halfH) };
  };
  const { x, y, z } = settle(view);
  const scale = base * z;

  useEffect(() => {
    setFree(false);
    setView(active ? { ...at(active), z: PLACE_GROUPS.find((g) => g.id === active.group).near || NEAR } : { x: MAP_W / 2, y: MAP_H / 2, z: 1 });
  }, [active]);

  /** Zoom about a point of the frame, so what is under the fingers stays there. */
  const zoomBy = (factor, point = { x: size.w / 2, y: size.h / 2 }) =>
    setView((old) => {
      const v = settle(old);
      const next = clamp(v.z * factor, 1, MAX_ZOOM);
      const dx = point.x - size.w / 2;
      const dy = point.y - size.h / 2;
      return settle({ z: next, x: v.x + dx / (base * v.z) - dx / (base * next), y: v.y + dy / (base * v.z) - dy / (base * next) });
    });
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;

  // A trackpad pinch arrives as ctrl+wheel. A plain wheel is left alone, so the room still scrolls.
  useEffect(() => {
    const frame = frameRef.current;
    const onWheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const box = frame.getBoundingClientRect();
      setFree(true);
      zoomRef.current(Math.exp(-e.deltaY * 0.012), { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e) => {
    if (e.target.closest("button")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e) => {
    const held = pointers.current;
    const last = held.get(e.pointerId);
    if (!last) return;
    const now = { x: e.clientX, y: e.clientY };
    setFree(true);
    if (held.size === 2) {
      const other = [...held].find(([id]) => id !== e.pointerId)[1];
      const box = frameRef.current.getBoundingClientRect();
      const before = Math.hypot(last.x - other.x, last.y - other.y) || 1;
      zoomBy(Math.hypot(now.x - other.x, now.y - other.y) / before, {
        x: (now.x + other.x) / 2 - box.left,
        y: (now.y + other.y) / 2 - box.top,
      });
    } else {
      setView((old) => {
        const v = settle(old);
        return settle({ ...v, x: v.x - (now.x - last.x) / scale, y: v.y - (now.y - last.y) / scale });
      });
    }
    held.set(e.pointerId, now);
  };
  const letGo = (e) => pointers.current.delete(e.pointerId);

  const shown = SACRED_PLACES.filter((p) => p.group === group || (group === "near" && p.group === "road"));
  const reached = active?.group === "road" ? ROAD.indexOf(active) : -1;
  const line = (px) => px / scale;
  const sides = layNames(
    shown.map((p) => {
      const [nx, ny] = p.nudge || [0, 0];
      const pos = at(p);
      return {
        id: p.id, name: p.name, side: p.side, major: p.major, active: p === active,
        r: p === active ? 33 : p.group === "road" ? 12 : 8,
        x: size.w / 2 + (pos.x - x) * scale + nx,
        y: size.h / 2 + (pos.y - y) * scale + ny,
      };
    }),
    size.w
  );

  return (
    <div
      className={"mapFrame" + (free ? " free" : "") + (z > 1.02 ? " zoomed" : "") + (z > 1.9 ? " close" : "")}
      ref={frameRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      style={{ "--unscale": 1 / scale }}
    >
      <div
        className="mapSheet"
        style={{
          width: MAP_W,
          height: MAP_H,
          transform: `translate(${size.w / 2 - x * scale}px, ${size.h / 2 - y * scale}px) scale(${scale})`,
        }}
      >
        <img src="/sacred-map.jpg" alt="Map of the Indian subcontinent, its mountains and rivers" draggable={false} />
        <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden="true">
          <g className="mapRivers">
            {Object.entries(RIVERS).map(([name, d]) => (
              <path key={name} d={d} strokeWidth={name === "Ganga" ? 2.6 : 1.5} />
            ))}
          </g>
          {LETTERING.map((l) => {
            const p = at(l);
            return (
              <text
                key={l.text}
                className={l.river ? "river" : l.land ? "land" : "sea"}
                transform={`translate(${p.x} ${p.y}) rotate(${l.turn})`}
                fontSize={l.size}
              >
                {l.text}
              </text>
            );
          })}
          {REALMS.map((l) => {
            const p = at(l);
            return <text key={l.text} className="realm" x={p.x} y={p.y} fontSize={line(17)}>{l.text}</text>;
          })}
          {(group === "road" || group === "near") && (
            <g className="mapRoad">
              {SEGMENTS.map((d, i) => (
                <React.Fragment key={d}>
                  <path className="ahead" d={d} strokeWidth={line(2.5)} strokeDasharray={`${line(2)} ${line(7)}`} />
                  <path className={"walked" + (i < reached ? " done" : "")} d={d} pathLength="1" strokeWidth={line(4)} />
                </React.Fragment>
              ))}
            </g>
          )}
        </svg>
        {shown.map((p) => {
          const pos = at(p);
          const [nx, ny] = p.nudge || [0, 0];
          const stop = ROAD.indexOf(p);
          return (
            <button
              key={p.id}
              type="button"
              className={
                ((sides[p.id] || p.side) === "right" ? "mapPin onRight" : "mapPin onLeft") + (p === active ? " active" : "") + (sides[p.id] ? " named" : "") + (stop < 0 ? " spur" : "")
              }
              style={{ left: pos.x, top: pos.y, "--nx": `${nx}px`, "--ny": `${ny}px` }}
              aria-label={p.name}
              aria-pressed={p === active}
              onClick={() => onPick(p.id)}
            >
              <span className="mapPinDot">
                {p === active ? <img src={picture(`place:${p.id}`).small} alt="" /> : stop >= 0 ? stop + 1 : null}
              </span>
              <span className="mapPinName">{p.name}</span>
            </button>
          );
        })}
      </div>
      <div className="mapControls">
        <button type="button" title="Zoom in" onClick={() => { setFree(false); zoomBy(1.6); }}>
          <Plus size={18} />
        </button>
        <button type="button" title="Zoom out" onClick={() => { setFree(false); zoomBy(1 / 1.6); }}>
          <Minus size={18} />
        </button>
        <button type="button" title="See the whole map" onClick={() => { setFree(false); setView({ x: MAP_W / 2, y: MAP_H / 2, z: 1 }); }}>
          <Maximize2 size={16} />
        </button>
      </div>
    </div>
  );
}

/** Sacred Geography: walk Rama's road on the map, or wander to the other places of the tradition. */
export default function SacredMap({ onClose, onAsk, onLegend = () => {}, initial = null }) {
  const [activeId, setActiveId] = useState(placeById(initial)?.id || "ayodhya");
  const [travelling, setTravelling] = useState(false);
  const stageRef = useRef(null);
  const place = placeById(activeId);
  const group = place.group;
  const list = useMemo(() => placesIn(group), [group]);
  const index = list.indexOf(place);

  const go = (id) => {
    setTravelling(false);
    setActiveId(id);
  };

  useEffect(() => {
    if (!travelling) return undefined;
    const next = ROAD[ROAD.indexOf(place) + 1];
    if (!next) {
      setTravelling(false);
      return undefined;
    }
    const timer = setTimeout(() => setActiveId(next.id), STOP_MS);
    return () => clearTimeout(timer);
  }, [travelling, place]);

  const ask = () => {
    onAsk(
      group === "beyond" || group === "bengal"
        ? `What do the scriptures say about ${place.name}?`
        : `What happens at ${place.name} (${place.modern}) in the Ramayana?`
    );
    onClose();
  };

  const legend = legendAt(place.id);
  const from = group === "road" && index > 0 ? list[index - 1] : null;

  return (
    <Room
      title="Sacred Geography"
      sanskrit="तीर्थयात्रा"
      subtitle="Walk with Rama from Ayodhya to Lanka, then east to Bengal and on to the peaks and cities of the Puranas."
      art="place:kishkindha"
      focus="50% 60%"
      tabs={PLACE_GROUPS}
      tab={group}
      onTab={(id) => go(placesIn(id)[0].id)}
      className="mapRoom"
      onClose={onClose}
    >
      <div className="mapStage" ref={stageRef}>
        <MapView group={group} active={place} onPick={go} />

        <article className="placeCard" key={place.id} aria-live={travelling ? "off" : "polite"}>
          <figure>
            <Picture id={`place:${place.id}`} />
            <figcaption><Credit id={`place:${place.id}`} /></figcaption>
          </figure>
          <p className="placeEra">
            {group === "road" ? `Stop ${index + 1} of ${list.length}: ${place.era.toLowerCase()}` : place.era}
          </p>
          <h3>{place.name}</h3>
          <p className="placeModern">
            {place.modern}
            {from && `, about ${Math.round(kmBetween(from, place) / 5) * 5} km from ${from.name} in a straight line`}
          </p>
          <p>{place.summary}</p>
          {place.cite && <cite>{place.cite}</cite>}
          <p className="placeTradition">
            <b>What people say here</b>
            {place.tradition}
          </p>
          <div className="placeActions">
            <button type="button" className="btnPrimary" onClick={ask}>Ask about {place.name}</button>
            <span className="placeSteps">
              <button type="button" title="Previous place" disabled={index === 0} onClick={() => go(list[index - 1].id)}>
                <ChevronLeft size={20} />
              </button>
              <button type="button" title="Next place" disabled={index === list.length - 1} onClick={() => go(list[index + 1].id)}>
                <ChevronRight size={20} />
              </button>
            </span>
          </div>
          {legend && (
            <button type="button" className="legendLink" onClick={() => { onClose(); onLegend(legend.id); }}>
              <BookOpen size={18} />
              <span><b>{legend.title}</b>{legend.line}</span>
              <ChevronRight size={18} />
            </button>
          )}
          {group === "road" && (
            <button
              type="button"
              className="quietBtn travelBtn"
              onClick={() => {
                if (!travelling && index === list.length - 1) setActiveId(list[0].id);
                setTravelling(!travelling);
              }}
            >
              {travelling ? <Pause size={16} /> : <Play size={16} />}
              {travelling ? "Rest here" : "Travel the whole road"}
            </button>
          )}
        </article>
      </div>

      {PLACE_GROUPS.map((g) => (
        <section key={g.id} className="placeGroup">
          <h3 className="roomHeading">{g.label}</h3>
          <p className="roomNote">{g.blurb}</p>
          <div className="cardGrid">
            {placesIn(g.id).map((p) => (
              <button
                key={p.id}
                type="button"
                className={"photoCard" + (p === place ? " active" : "")}
                onClick={() => {
                  go(p.id);
                  stageRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
                }}
              >
                <Picture id={`place:${p.id}`} small decorative />
                <span>
                  <b>{p.name}</b>
                  <span>{p.era}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="roomNote">
        The map is drawn from Natural Earth's public-domain survey of land, relief and rivers, and shows no modern
        borders. Which places belong to the story is a matter of tradition, and traditions differ.
      </p>
    </Room>
  );
}
