import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import Room from "./Room";
import { Credit, Picture } from "./pictures";
import { PROMPT_CATEGORIES, promptsFor } from "./promptData";

export default function PromptLibrary({ onClose, onAsk }) {
  const [category, setCategory] = useState(PROMPT_CATEGORIES[0].id);
  const current = PROMPT_CATEGORIES.find((c) => c.id === category);

  return (
    <Room
      title="Prompt Library"
      sanskrit="जिज्ञासा"
      subtitle="Questions worth asking, from the first one a child asks to the ones scholars still argue over."
      art="ganga"
      focus="50% 30%"
      tabs={PROMPT_CATEGORIES}
      tab={category}
      onTab={setCategory}
      onClose={onClose}
    >
      <div className="promptSpread" key={category}>
        <figure>
          <Picture id={current.image} />
          <figcaption><Credit id={current.image} /></figcaption>
        </figure>
        <div className="promptList">
          {promptsFor(category).map((p) => (
            <button
              key={p.id}
              className="promptCard"
              type="button"
              onClick={() => {
                onAsk(p.prompt);
                onClose();
              }}
            >
              <span>
                <span className="suggestLead">{p.lead}</span> <span className="suggestRest">{p.rest}</span>
              </span>
              <ArrowUpRight size={18} />
            </button>
          ))}
        </div>
      </div>
    </Room>
  );
}
