import React, { useEffect, useState } from "react";
import { Bookmark, Check, Copy, Image, Share2, Volume2, VolumeX } from "lucide-react";
import api from "./api";
import { firstQuote, shareCard } from "./shareCard";

/** An answer as plain words: no pictures, drawings, headings or emphasis marks. For the clipboard and the voice. */
export const plain = (markdown) =>
  markdown.replace(/^```[\s\S]*?(?:^```$|$(?![\s\S]))/gm, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^#+\s*|^>\s?|\*\*|__|(?<!\w)[*_]|[*_](?!\w)/gm, "").replace(/\n{3,}/g, "\n\n").trim();

/** Keep it, copy it, pass it on, or have it read aloud by the device's own voice. */
export default function AnswerActions({ message, text, question }) {
  const [saved, setSaved] = useState(!!message.saved);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState("");
  const words = plain(text);
  const speech = window.speechSynthesis;
  // Only a line that was found on its page is worth putting on a card.
  const quotes = message.meta?.quotes;
  const quote = question && quotes?.checked && !quotes.missing?.length ? firstQuote(text) : "";

  useEffect(() => () => { if (speaking) speech.cancel(); }, [speaking, speech]);

  const save = async () => {
    setNote("");
    setSaved(!saved);
    try {
      await api.saveAnswer(message.id, !saved);
    } catch {
      setSaved(saved);
      setNote("That didn't save. Please try again.");
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${words}\n\nFrom Grantha, askgrantha.com`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNote("Your browser didn't allow copying.");
    }
  };
  const share = () => navigator.share({ title: "From Grantha", text: words, url: "https://askgrantha.com" }).catch(() => {});
  const listen = () => {
    speech.cancel();
    if (speaking) return setSpeaking(false);
    const voice = new SpeechSynthesisUtterance(words);
    voice.rate = 0.95;
    voice.onend = voice.onerror = () => setSpeaking(false);
    speech.speak(voice);
    return setSpeaking(true);
  };

  return (
    <div className="answerActions">
      {message.id && (
        <button type="button" onClick={save} aria-pressed={saved} title={saved ? "Saved. Press to remove." : "Save this answer"}>
          <Bookmark size={16} fill={saved ? "currentColor" : "none"} />
        </button>
      )}
      <button type="button" onClick={copy} title={copied ? "Copied" : "Copy this answer"}>{copied ? <Check size={16} /> : <Copy size={16} />}</button>
      {quote && (
        <button type="button" onClick={() => shareCard({ quote, question }).catch(() => setNote("The picture could not be made."))} title="Make a picture of the quotation"><Image size={16} /></button>
      )}
      {navigator.share && <button type="button" onClick={share} title="Share this answer"><Share2 size={16} /></button>}
      {speech && <button type="button" onClick={listen} aria-pressed={speaking} title={speaking ? "Stop reading" : "Read it aloud"}>{speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>}
      {note && <span role="status">{note}</span>}
    </div>
  );
}
