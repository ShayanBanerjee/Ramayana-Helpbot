import React from "react";
import { ART, artUrl } from "./libraryData";

// The epic in eight paintings. Each leaf slides over the last as the reader scrolls.
const CHAPTERS = [
  { image: "kaikeyi", focus: "50% 88%", title: "A promise falls due", text: "On the eve of the coronation, a queen asks for two old boons.", cta: "Hear Kaikeyi", open: { persona: "kaikeyi" } },
  { image: "paduka", title: "The throne nobody would take", text: "Bharata carries home his brother's sandals and crowns those.", cta: "Hear Bharata", open: { persona: "bharata" } },
  { image: "jatayu", title: "An old bird against a king", text: "Jatayu knows he will lose. He flies anyway.", cta: "Read the episode", open: { entry: "jatayu" } },
  { image: "ashoka", title: "A year beneath a tree", text: "She is offered a kingdom every day, and every day she says no.", cta: "Hear Sita", open: { persona: "sita" } },
  { image: "vali", title: "The arrow from the trees", text: "A dying king asks the hero to explain himself.", cta: "Hear Vali", open: { persona: "vali" } },
  { image: "varuna", title: "The sea gives way", text: "Five days, a hundred leagues of rock and timber. And a ridge that satellites can see.", cta: "Compare the evidence", open: { science: "setu" } },
  { image: "agni", title: "The fire", text: "The war is won. The hardest scene in the book comes after it.", cta: "Read the episode", open: { entry: "agni-pariksha" } },
  { image: "coronation", title: "The price of the crown", text: "The golden age begins. Ask who paid for it.", cta: "Hear Rama", open: { persona: "rama" } },
];

export default function StoryScroll({ onOpen }) {
  return (
    <section className="story" aria-label="The story in eight paintings">
      {CHAPTERS.map((c, i) => (
        <article key={c.image} className="storyLeaf" style={{ "--n": i, "--focus": c.focus }}>
          <div className="storyInner">
            <img src={artUrl(c.image)} alt={ART[c.image].alt} loading="lazy" />
            <div className="storyText">
              <h3>{c.title}</h3>
              <p>{c.text}</p>
              <button type="button" onClick={() => onOpen(c.open)}>{c.cta}</button>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
