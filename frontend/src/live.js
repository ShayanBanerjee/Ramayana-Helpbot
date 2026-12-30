// What the sub-agents are doing right now. Kept outside React state: tokens arrive many times a
// second, and only the live bubble should re-render for them, not the whole app.
const EMPTY = { stage: "listening", passages: 0, agents: [], text: "" };

let snapshot = EMPTY;
let timer = null;
const listeners = new Set();

const publish = () => {
  timer = null;
  listeners.forEach((l) => l());
};

export const live = {
  get: () => snapshot,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  reset() {
    snapshot = EMPTY;
    publish();
  },
  push(event) {
    const s = snapshot;
    if (event.type === "token") snapshot = { ...s, text: s.text + event.text };
    if (event.type === "stage") {
      snapshot = {
        ...s,
        stage: event.stage,
        passages: event.passages ?? s.passages,
        agents: event.agents ? event.agents.map((id) => ({ id, state: "waiting" })) : s.agents,
      };
    }
    if (event.type === "agent") {
      const { type, ...update } = event;
      snapshot = { ...s, agents: s.agents.map((a) => (a.id === event.id ? { ...a, ...update } : a)) };
    }
    timer ??= setTimeout(publish, 50);
  },
};
