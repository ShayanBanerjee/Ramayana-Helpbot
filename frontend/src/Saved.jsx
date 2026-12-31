import React, { useEffect, useState } from "react";
import api from "./api";
import Prose from "./Prose";
import Room from "./Room";
import { splitFollowUps } from "./answerText";

/** Answers the reader chose to keep. */
export default function Saved({ onOpenConversation, onClose }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.saved().then((res) => setItems(res.data.saved)).catch(() => setError(true));
  }, []);

  return (
    <Room title="Saved answers" sanskrit="स्मृति" subtitle="The ones you wanted to come back to." label="Saved answers" art="paduka" focus="50% 35%" onClose={onClose}>
      {error && <p className="authError">Could not load your saved answers. Please try again.</p>}
      {items?.length === 0 && <p className="roomLede">Nothing here yet. Under any answer, press the bookmark, and it will wait for you on this page.</p>}
      <ul className="savedList">
        {items?.map((m) => (
          <li key={m.id}>
            <Prose>{splitFollowUps(m.content).answer}</Prose>
            <div className="savedActions">
              <button type="button" className="quietBtn" onClick={() => onOpenConversation(m.conversation)}>Open the conversation</button>
              <button type="button" className="quietBtn" onClick={() => api.saveAnswer(m.id, false).then(() => setItems((all) => all.filter((x) => x.id !== m.id))).catch(() => setError(true))}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </Room>
  );
}
