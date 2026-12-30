import React, { useLayoutEffect, useSyncExternalStore } from "react";
import ReactMarkdown from "react-markdown";
import { Check, X } from "lucide-react";
import { live } from "./live";
import { voiceById } from "./voices";
import { AgentIcon } from "./Sabha";
import { splitFollowUps } from "./answerText";

const STAGES = {
  listening: () => "Listening to the question",
  reading: () => "Opening the books",
  writing: (n) => (n ? `Writing from ${n} passages` : "Writing"),
  council: () => "Every guide is reading at once",
  weaving: () => "Drawing the voices together",
};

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

  useLayoutEffect(() => {
    const el = scrollRef?.current;
    // Follow along only for a reader who is already at the bottom.
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  });

  return (
    <div className="live">
      <p className="liveStage" role="status">
        <span className="liveFlame" aria-hidden="true" />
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
      {text && (
        <div className="msgBody liveText">
          <ReactMarkdown>{splitFollowUps(text).answer}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}
