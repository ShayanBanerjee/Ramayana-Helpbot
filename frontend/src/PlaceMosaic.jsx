import React from "react";
import { Picture } from "./pictures";
import { placeById } from "./sacredGeography";

// The landing page's glimpse of the map. The first is shown largest.
const SHOWN = [
  { id: "rameswaram", line: "The corridor by the sea, where the bridge to Lanka began." },
  { id: "kishkindha", line: "Boulder hills, where Rama met Hanuman." },
  { id: "varanasi", line: "The city Shiva never leaves." },
  { id: "kailash", line: "The mountain Ravana tried to lift." },
  { id: "kedarnath", line: "Where the Pandavas came to be forgiven." },
];

export default function PlaceMosaic({ onOpen, onAyodhya }) {
  return (
    <div className="mosaic">
      {SHOWN.map(({ id, line }, i) => (
        <button key={id} type="button" className="photoCard" onClick={() => onOpen(id)}>
          <Picture id={`place:${id}`} small={i > 0} decorative />
          <span>
            <b>{placeById(id).name}</b>
            <span>{line}</span>
          </span>
        </button>
      ))}
      <button type="button" className="photoCard" onClick={onAyodhya}>
        <Picture id="place:sarayu-ghats" decorative />
        <span>
          <b>Ayodhya today</b>
          <span>Its temples and river steps, and how to visit them.</span>
        </span>
      </button>
    </div>
  );
}
