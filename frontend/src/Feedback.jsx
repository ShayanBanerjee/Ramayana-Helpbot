import React, { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import api from "./api";

/** Thumbs under an answer, then room to say why. Saved at once; the words are optional. */
export default function Feedback({ messageId, initial }) {
  const [rating, setRating] = useState(initial?.rating || null);
  const [comment, setComment] = useState(initial?.comment || "");
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState(null);

  const save = async (nextRating, nextComment) => {
    const before = rating;
    setRating(nextRating);
    setNote(null);
    try {
      await api.feedback(messageId, nextRating, nextComment);
      return true;
    } catch {
      setRating(before);
      setNote("That didn't save. Please try again.");
      return false;
    }
  };

  const rate = async (value) => {
    const next = rating === value ? null : value;
    setWriting(next !== null);
    if (!next) setComment("");
    if (!(await save(next, next ? comment : ""))) setWriting(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (await save(rating, comment)) {
      setWriting(false);
      setNote("Thank you. We read every note.");
    }
  };

  return (
    <div className="feedback">
      <div className="feedbackRow">
        <span>Was this helpful?</span>
        <button type="button" aria-label="Helpful" aria-pressed={rating === "up"} onClick={() => rate("up")}>
          <ThumbsUp size={15} />
        </button>
        <button type="button" aria-label="Not helpful" aria-pressed={rating === "down"} onClick={() => rate("down")}>
          <ThumbsDown size={15} />
        </button>
        {note && <span role="status">{note}</span>}
      </div>
      {writing && (
        <form className="feedbackForm" onSubmit={submit}>
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={2000}
            aria-label="Your comment"
            placeholder={rating === "up" ? "What did it get right? (optional)" : "What was wrong or missing? (optional)"}
          />
          <button type="submit" className="btnPrimary">Send</button>
        </form>
      )}
    </div>
  );
}
