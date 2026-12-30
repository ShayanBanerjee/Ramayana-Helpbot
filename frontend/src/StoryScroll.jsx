import React, { useRef } from "react";
import { ART, artUrl } from "./libraryData";

// The Ramayana as one long painted scroll, unrolled sideways as the reader scrolls down, the way
// the patachitra singers of Bengal unroll theirs. Without scroll-driven animation, or with reduced
// motion, it is an ordinary strip to swipe.
const SCENES = [
  { image: "birth", title: "Four sons", text: "A childless king is given four princes. One of them is more than he seems.", cta: "Read what came first", open: { entry: "rishyashringa" } },
  { image: "kaikeyi", title: "A promise falls due", text: "On the eve of the coronation, a queen asks for two old boons.", cta: "Hear Kaikeyi", open: { persona: "kaikeyi" } },
  { image: "forest", title: "Fourteen years", text: "A leaf hut, a fire, and the three of them.", cta: "Hear Lakshmana", open: { persona: "lakshmana" } },
  { image: "paduka", title: "The throne nobody would take", text: "Bharata carries home his brother's sandals and crowns those.", cta: "Hear Bharata", open: { persona: "bharata" } },
  { image: "golden-deer", title: "The deer that was not a deer", text: "Lakshmana says it is a trick. Sita wants it. Rama goes.", cta: "Read the episode", open: { entry: "golden-deer" } },
  { image: "jatayu-battle", title: "An old bird against a king", text: "Jatayu knows he will lose. He flies anyway.", cta: "Read the episode", open: { entry: "jatayu" } },
  { image: "lanka-garden", title: "A year behind golden walls", text: "She is offered a kingdom every day, and every day she says no.", cta: "Hear Sita", open: { persona: "sita" } },
  { image: "sugriva-challenge", title: "The arrow from the trees", text: "One brother calls the other out to fight. A third man is hiding.", cta: "Hear Vali", open: { persona: "vali" } },
  { image: "ashoka-grove", title: "A small shape in the branches", text: "Hanuman has leapt the sea. Now he has to speak without frightening her.", cta: "Hear Hanuman", open: { persona: "hanuman" } },
  { image: "varuna", title: "The sea gives way", text: "Five days, a hundred leagues of rock and timber. And a ridge that satellites can see.", cta: "Compare the evidence", open: { science: "setu" } },
  { image: "monkey-battle", title: "The war", text: "Teeth, trees and boulders against the armies of Lanka.", cta: "Hear Ravana", open: { persona: "ravana" } },
  { image: "ravana-duel", title: "Ten heads, one arrow", text: "The last duel. Even his enemies call him great.", cta: "Hear Vibhishana", open: { persona: "vibhishana" } },
  { image: "agni", title: "The fire", text: "The war is won. The hardest scene in the book comes after it.", cta: "Read the episode", open: { entry: "agni-pariksha" } },
  { image: "coronation", title: "The price of the crown", text: "The golden age begins. Ask who paid for it.", cta: "Hear Rama", open: { persona: "rama" } },
];

export default function StoryScroll({ onOpen }) {
  const ref = useRef(null);

  // The strip moves with the page's scroll, so tabbing to a scene that is off to the side has to
  // scroll the page to where that scene is in view.
  const reveal = (e, i) => {
    const section = ref.current;
    const page = section.closest(".chat");
    if (!page || !e.target.matches(":focus-visible") || getComputedStyle(section).viewTimelineName !== "--phad") return;
    const top = section.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
    page.scrollTop = top + (section.offsetHeight - page.clientHeight) * (i / (SCENES.length - 1));
  };

  return (
    <section className="phad" ref={ref} style={{ "--scenes": SCENES.length }} aria-label={`The Ramayana in ${SCENES.length} paintings`}>
      <div className="phadStage">
        <ol className="phadStrip">
          {SCENES.map((s, i) => (
            <li key={s.image} className="phadScene">
              <img src={artUrl(s.image)} alt={ART[s.image].alt} width={ART[s.image].w} height={ART[s.image].h} loading="lazy" />
              <div className="phadText">
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <button type="button" className="sceneBtn" onFocus={(e) => reveal(e, i)} onClick={() => onOpen(s.open)}>{s.cta}</button>
              </div>
            </li>
          ))}
        </ol>
        <div className="phadProgress" aria-hidden="true"><i /></div>
      </div>
    </section>
  );
}
