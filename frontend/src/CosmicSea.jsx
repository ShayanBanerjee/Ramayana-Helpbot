import React from "react";
import { ART, artUrl } from "./libraryData";

/** Scrolling opens a small window onto the cosmic ocean until the painting fills the page. */
export default function CosmicSea({ onOpen }) {
  return (
    <section className="sea" aria-label="Before the story, the sea">
      <div className="seaStage">
        <img className="seaArt" src={artUrl("ananta")} alt={ART.ananta.alt} loading="lazy" />
        <div className="seaShade" />
        <h2 className="seaLine">Before the story, the sea.</h2>
        <p className="seaLine">
          “When the world was deluged, Vishnu the Divine Superior Lord was reclining on the serpent bed at the end of
          Kalpa.”
          <cite>Markandeya Purana, Dutt, p. 342</cite>
        </p>
        <div className="seaLine">
          <p>From his navel a lotus rises, and on it Brahma opens his eyes.</p>
          <button type="button" className="sceneBtn" onClick={() => onOpen({ entry: "cosmic-sea" })}>
            Read how it begins
          </button>
        </div>
      </div>
    </section>
  );
}
