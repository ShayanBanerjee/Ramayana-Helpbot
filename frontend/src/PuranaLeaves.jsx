import React from "react";
import { ART, LIBRARY, artUrl } from "./libraryData";

// Older stories, one painting to a leaf. Each leaf slides over the last as the reader scrolls.
const LEAVES = [
  { id: "ganga", focus: "50% 40%" },
  { id: "vamana", focus: "50% 45%" },
  { id: "gajendra", focus: "50% 60%" },
  { id: "govardhan", focus: "50% 22%" },
  { id: "raktabija", focus: "50% 50%" },
  { id: "muchukunda", focus: "50% 40%" },
].map((leaf) => ({ ...leaf, entry: LIBRARY.find((e) => e.id === leaf.id) }));

export default function PuranaLeaves({ onOpen }) {
  return (
    <section className="story" aria-label="Stories from the Puranas">
      {LEAVES.map(({ id, focus, entry }, i) => (
        <article key={id} className="storyLeaf" style={{ "--n": i, "--focus": focus }}>
          <div className="storyInner">
            <img src={artUrl(entry.image)} alt={ART[entry.image].alt} loading="lazy" />
            <div className="storyText">
              <h3>{entry.title}</h3>
              <p>{entry.question}</p>
              <button type="button" className="sceneBtn" onClick={() => onOpen({ entry: id })}>Read the story</button>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
