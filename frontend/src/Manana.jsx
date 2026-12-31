import React, { useState } from "react";
import Room from "./Room";
import Tale from "./Tale";
import { StoryCard } from "./cards";
import { agentById } from "./agentsData";
import { QUIET, QUIET_GROUPS, quietById } from "./quietData";

/** Questions to sit with: each opens on an answer from the books, and ends with one for the reader. */
export default function Manana({ initial = null, onClose, onAsk }) {
  const [open, setOpen] = useState(quietById(initial)?.id || null);
  const [group, setGroup] = useState(quietById(initial)?.group || QUIET_GROUPS[0].id);
  const question = quietById(open);
  const shelf = QUIET_GROUPS.find((g) => g.id === group);
  const inGroup = QUIET.filter((q) => q.group === group);
  const next = question && inGroup[(inGroup.indexOf(question) + 1) % inGroup.length];

  return (
    <Room
      title="Questions to sit with"
      sanskrit="मनन"
      subtitle="Old questions, answered from the page they were asked on. Take one. There's no hurry."
      art="markandeya"
      focus="50% 36%"
      tabs={QUIET_GROUPS}
      tab={group}
      onTab={setGroup}
      back={question ? { label: shelf.label, onClick: () => setOpen(null) } : null}
      top={open || group}
      onClose={onClose}
    >
      {question ? (
        <Tale {...question} paragraphs={question.answer}>
          <p className="quietSit"><b>To carry away</b> {question.sit}</p>
          <div className="universeActions">
            <button type="button" className="btnPrimary" onClick={() => { onAsk(question.ask, { agent: question.agent }); onClose(); }}>
              Go deeper with {agentById(question.agent).name}
            </button>
            <button type="button" className="quietBtn" onClick={() => setOpen(next.id)}>Next: {next.title}</button>
          </div>
        </Tale>
      ) : (
        <>
          <p className="roomLede">{shelf.lede}</p>
          <div className="storyGrid even">
            {inGroup.map((q) => <StoryCard key={q.id} story={q} onClick={() => setOpen(q.id)} />)}
          </div>
        </>
      )}
    </Room>
  );
}
