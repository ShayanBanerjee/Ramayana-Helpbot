import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, MessageCircleQuestion, MessagesSquare } from "lucide-react";
import api from "./api";
import useDismiss from "./useDismiss";
import { PERSONAS } from "./personasData";
import { SACRED_PLACES } from "./sacredGeography";
import { STORIES } from "./stories";

// "Sita" should find "Sītā", and "ram" should find "Rama".
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const PLACES = [
  ...STORIES.map((s) => ({ label: s.title, hint: "Story", open: s.open, words: `${s.title} ${s.line} ${s.about}` })),
  ...PERSONAS.map((p) => ({ label: `Speak with ${p.name}`, hint: "Character", open: { persona: p.id }, words: `${p.name} ${p.epithet}` })),
  ...SACRED_PLACES.map((p) => ({ label: p.name, hint: "On the map", open: { place: p.id }, words: p.name })),
].map((p) => ({ ...p, words: fold(p.words) }));

const ICONS = { ask: MessageCircleQuestion, talk: MessagesSquare, Story: BookOpen };

/** Everything within reach of the keyboard: go anywhere, find an old conversation, or just ask. */
export default function Palette({ rooms, onOpen, onAsk, onConversation, onClose }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState([]);
  const [at, setAt] = useState(0);
  const panelRef = useDismiss(onClose);
  const q = fold(text.trim());

  useEffect(() => {
    setFound([]);
    if (q.length < 3) return undefined;
    let current = true;
    const wait = setTimeout(() => {
      api.search(text.trim()).then((res) => current && setFound(res.data.found)).catch(() => {});
    }, 250);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [q, text]);

  const items = useMemo(() => {
    const here = rooms.filter((r) => fold(r.label).includes(q)).map((r) => ({ ...r, hint: "Open" }));
    if (!q) return here;
    const places = PLACES.filter((p) => p.words.includes(q)).sort((a, b) => fold(b.label).startsWith(q) - fold(a.label).startsWith(q)).slice(0, 7);
    const talks = found.filter((m, i) => found.findIndex((x) => x.conversation === m.conversation) === i).slice(0, 5).map((m) => ({ label: m.text, hint: "Your conversations", icon: "talk", conversation: m.conversation }));
    return [...here, ...places, ...talks, { label: `Ask: ${text.trim()}`, hint: "Question", icon: "ask", ask: text.trim() }];
  }, [q, text, rooms, found]);
  useEffect(() => setAt(0), [q]);

  const choose = (item) => {
    if (!item) return;
    onClose();
    if (item.ask) onAsk(item.ask);
    else if (item.conversation) onConversation(item.conversation);
    else if (item.run) item.run();
    else onOpen(item.open);
  };
  const onKey = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      setAt((i) => (i + step + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(items[at]);
    }
  };

  return (
    <div className="paletteOverlay" onClick={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Find anything" tabIndex={-1} ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder="Find a story, a place, a person, or ask"
          role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[at] ? `palette-${at}` : undefined} aria-label="Find anything"
        />
        <ul id="palette-list" role="listbox">
          {items.map((item, i) => {
            const Icon = ICONS[item.icon || item.hint] || ArrowRight;
            return (
              <li
                key={`${item.hint}:${item.label}:${i}`} id={`palette-${i}`} role="option" aria-selected={i === at}
                ref={(el) => i === at && el?.scrollIntoView?.({ block: "nearest" })}
                onMouseMove={() => setAt(i)} onClick={() => choose(item)}
              >
                <Icon size={16} /> <span>{item.label}</span> <small>{item.hint}</small>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
