import React, { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Check, X } from "lucide-react";
import { live } from "./live";
import { voiceById } from "./voices";
import AgentIcon from "./AgentIcon";
import { readAnswer } from "./answerText";
import { QUIET } from "./quietData";
import { Lenses } from "./Exchange";
import Prose from "./Prose";

const STAGES = {
  listening: () => "Listening to the question",
  reading: () => "Opening the books",
  writing: (n) => (n ? `Writing from ${n} passages` : "Writing"),
  council: () => "Every guide is reading at once",
  weaving: () => "Drawing the voices together",
};
// Three lamps, lit one after another.
const LAMP = { listening: 0, reading: 1, council: 1, writing: 2, weaving: 2 };

const STATES = {
  waiting: () => "Waiting for the books",
  reading: () => "Searching the books",
  writing: (a) => `Writing from ${a.passages} passages`,
  done: () => "Has spoken",
  failed: () => "Could not answer",
};

/** The answer while it is being made: who is working, on what, and the words as they arrive. */
export default function LiveAnswer({ scrollRef }) {
  const { stage, passages, agents, text } = useSyncExternalStore(live.subscribe, live.get);
  const [line] = useState(() => QUIET[Math.floor(Math.random() * QUIET.length)]); // something to read meanwhile
  // A heading still being typed would flash up and vanish.
  const { answer, lenses } = readAnswer(text.replace(/\n#[^\n]*$/, "").replace(/^#[^\n]*$/, ""));

  useLayoutEffect(() => {
    const el = scrollRef?.current;
    // Follow along only for a reader who is already at the bottom.
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  });

  return (
    <article className={"leaf live" + (answer ? " whole" : "")}>
      <p className="liveStage" role="status">
        <span className="lamps" aria-hidden="true">
          {[0, 1, 2].map((n) => <i key={n} className={n < LAMP[stage] ? "lit" : n === LAMP[stage] ? "lit now" : ""} />)}
        </span>
        {(STAGES[stage] || STAGES.listening)(passages)}
      </p>
      {agents.length > 0 && (
        <ul className="liveAgents">
          {agents.map((a) => (
            <li key={a.id} className={"liveAgent " + a.state}>
              <span className="liveAgentIcon">
                {a.state === "done" ? <Check size={15} /> : a.state === "failed" ? <X size={15} /> : <AgentIcon id={a.id} size={15} />}
              </span>
              <span>
                <b>{voiceById(a.id)?.name || a.id}</b>
                <small>{STATES[a.state](a)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      {answer ? (
        <div className="msgBody liveText"><Prose>{answer}</Prose></div>
      ) : (
        <figure className="liveLine">
          <blockquote>{line.quote}</blockquote>
          <figcaption>While you wait, from the {line.cite.split(",")[0]}</figcaption>
        </figure>
      )}
      <Lenses lenses={lenses} />
    </article>
  );
}
