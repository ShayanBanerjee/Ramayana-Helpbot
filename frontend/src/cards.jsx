import React from "react";
import { Mandala } from "./DivineAmbience";
import { Picture } from "./pictures";
import { artUrl } from "./libraryData";
import { placeById } from "./sacredGeography";
import { KINDS } from "./stories";

// Cards the landing page shares with the rooms. They live apart from the rooms so that the rooms can
// be downloaded only when somebody opens one.

/** A painting where there is one; otherwise the first letter of their name, on a mandala. */
export function Portrait({ persona, className = "", small = false }) {
  if (persona.image) return <img className={className} src={artUrl(persona.image, small)} alt="" loading="lazy" style={{ objectPosition: persona.focus }} />;
  return (
    <span className={"portraitGlyph " + className} aria-hidden="true">
      <Mandala />
      <span lang="sa">{persona.devanagari}</span>
    </span>
  );
}

export function PersonaCard({ persona, onClick }) {
  return (
    <button type="button" className={"personaCard " + persona.circle} onClick={onClick}>
      <Portrait persona={persona} className="libraryCardArt" small />
      <span className="libraryCardText">
        <b>{persona.name}</b>
        <span>{persona.epithet}</span>
      </span>
    </button>
  );
}

export function LegendCard({ legend, onClick }) {
  return (
    <button type="button" className="photoCard" onClick={onClick}>
      <Picture id={legend.image} small decorative />
      <span>
        <small>{placeById(legend.place).name}</small>
        <b>{legend.title}</b>
        <span>{legend.line}</span>
      </span>
    </button>
  );
}

const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));

/** Any story in the feed. */
export function StoryCard({ story, onClick, large = false }) {
  return (
    <button type="button" className={"photoCard storyCard" + (large ? " large" : "")} onClick={onClick}>
      {story.image ? <Picture id={story.image} small={!large} decorative /> : <Mandala />}
      <span>
        {story.kind && <small>{KIND_LABEL[story.kind]}</small>}
        <b>{story.title}</b>
        <span>{story.line}</span>
      </span>
    </button>
  );
}
