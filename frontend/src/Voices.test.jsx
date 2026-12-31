import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import App from "./App";
import api from "./api";
import Drishti from "./Drishti";
import Vijnana from "./Vijnana";
import LiveAnswer from "./LiveAnswer";
import { live } from "./live";
import { splitFollowUps } from "./answerText";
import { ART } from "./libraryData";
import { CIRCLES, PERSONAS } from "./personasData";
import { SCIENCE } from "./scienceData";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("splitFollowUps", () => {
  it("accepts the headings and bullets models actually write", () => {
    for (const list of ["## You might also ask\n- One?\n- Two?", "**You might also ask:**\n1. One?\n2) Two?", "### Follow-up questions\n\n* One?\n* Two?"]) {
      expect(splitFollowUps("Answer.\n\n" + list)).toEqual({ answer: "Answer.", followUps: ["One?", "Two?"] });
    }
  });

  it("recognises a closing list of questions without a heading, but not other lists", () => {
    expect(splitFollowUps("Answer.\n\n- One?\n- Two?")).toEqual({ answer: "Answer.", followUps: ["One?", "Two?"] });
    expect(splitFollowUps("Four sons:\n- Rama\n- Bharata").followUps).toEqual([]);
  });

  it("keeps a section written after the list", () => {
    const { answer, followUps } = splitFollowUps("Mine.\n\n## You might also ask\n- One?\n\n### Stepping out of the voice\nThe text is silent.");
    expect(followUps).toEqual(["One?"]);
    expect(answer).toContain("The text is silent.");
  });
});

describe("api.chat", () => {
  afterEach(() => vi.unstubAllGlobals());

  // Splits the bytes at awkward places, including inside a Devanagari letter.
  const respond = (text, size = 7) => {
    const bytes = new TextEncoder().encode(text);
    const body = new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size));
        c.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, body }));
  };

  it("reports progress and resolves with the finished answer", async () => {
    respond('{"type":"stage","stage":"reading"}\n\n{"type":"token","text":"राम"}\n{"type":"done","answer":"राम","sources":[]}');
    const seen = [];
    const res = await api.realChat("Who?", { persona: "rama" }, (e) => seen.push(e));
    expect(seen).toEqual([{ type: "stage", stage: "reading" }, { type: "token", text: "राम" }]);
    expect(res.data.answer).toBe("राम");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ question: "Who?", stream: true, persona: "rama" });
  });

  it("rejects like axios on an error event or a dropped connection", async () => {
    respond('{"type":"error","status":502,"error":"No credit"}\n');
    await expect(api.realChat("Q")).rejects.toMatchObject({ response: { status: 502, data: { error: "No credit" } } });
    respond('{"type":"token","text":"half"}\n');
    await expect(api.realChat("Q")).rejects.toMatchObject({ response: { status: 0 } });
  });
});

describe("LiveAnswer", () => {
  it("shows each sub-agent's state and the words as they arrive", async () => {
    live.reset();
    render(<LiveAnswer />);
    await act(async () => {
      live.push({ type: "stage", stage: "council", agents: ["nyaya", "ravana"] });
      live.push({ type: "agent", id: "nyaya", state: "writing", passages: 9 });
      live.push({ type: "agent", id: "ravana", state: "done", view: "x" });
      live.push({ type: "token", text: "Both " });
      live.push({ type: "token", text: "agree." });
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(screen.getByText("Writing from 9 passages")).toBeInTheDocument();
    expect(within(screen.getByText("Ravana").closest("li")).getByText("Has spoken")).toBeInTheDocument();
    expect(screen.getByText("Both agree.")).toBeInTheDocument();
  });
});

describe("Drishti", () => {
  it("has a complete entry for every character", () => {
    for (const p of PERSONAS) {
      expect(CIRCLES.some((c) => c.id === p.circle), p.id).toBe(true);
      if (p.image) expect(ART[p.image], p.id).toBeTruthy();
      for (const key of ["charge", "plea", "quote", "cite", "believer", "sceptic", "devanagari", "epithet"]) {
        expect(p[key], `${p.id}.${key}`).toBeTruthy();
      }
      expect(p.asks.length, p.id).toBeGreaterThan(0);
    }
  });

  it("lets a reader question a character, and labels the divine voice as a reading", () => {
    const onAsk = vi.fn();
    render(<Drishti onAsk={onAsk} onClose={() => {}} />);
    click(/^Ravana/);
    fireEvent.change(screen.getByLabelText("Ask Ravana anything"), { target: { value: "Why?" } });
    fireEvent.submit(screen.getByLabelText("Ask Ravana anything").closest("form"));
    expect(onAsk).toHaveBeenCalledWith("Why?", { persona: "ravana" });
    click("All voices");
    click(new RegExp("^" + PERSONAS.find((p) => p.id === "ishvara").name));
    expect(screen.getByText(/not a revelation/)).toBeInTheDocument();
  });
});

describe("Vijnana", () => {
  it("links every finding to its source", () => {
    render(<Vijnana onAsk={() => {}} onClose={() => {}} />);
    for (const s of SCIENCE) {
      expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === s.url), s.id).toBe(true);
    }
  });
});

describe("speaking with a character in the app", () => {
  beforeEach(() => {
    api.me.mockResolvedValue({ data: { user: null } });
    api.conversations.mockResolvedValue({ data: { conversations: [], guest: { remaining: 5, limit: 5 } } });
  });

  it("stays in the conversation for typed questions, until the reader leaves it", async () => {
    api.chat.mockResolvedValue({
      data: { answer: "I am the king.", sources: [], meta: { persona: "ravana", quotes: { checked: 2, missing: ["an invented line of verse"] } } },
    });
    render(<App />);
    await screen.findByTestId("landingGreeting");
    click("Drishti: every side");
    // Inside the room: on some days the start page behind it has a card for Ravana too.
    const room = within(await screen.findByRole("dialog"));
    fireEvent.click(await room.findByRole("button", { name: /^Ravana/ }));
    fireEvent.click(await room.findByRole("button", { name: PERSONAS.find((p) => p.id === "ravana").asks[0] }));
    await waitFor(() => expect(screen.getByText("Speaking with Ravana")).toBeInTheDocument());
    expect(await screen.findByText(/1 of 2 quotations not found/)).toBeInTheDocument();

    const box = screen.getByPlaceholderText(/^Ask about/);
    fireEvent.change(box, { target: { value: "And your brother?" } });
    click("Send");
    await waitFor(() => expect(api.chat).toHaveBeenCalledTimes(2));
    expect(api.chat.mock.calls[1][1].persona).toBe("ravana");
    expect(api.chat.mock.calls[1][1]).not.toHaveProperty("suggested"); // typed words are never kept for reuse

    await waitFor(() => expect(screen.getByTitle("Back to automatic")).toBeEnabled());
    click("Back to automatic");
    fireEvent.change(box, { target: { value: "Who wrote this?" } });
    click("Send");
    await waitFor(() => expect(api.chat).toHaveBeenCalledTimes(3));
    expect(api.chat.mock.calls[2][1]).not.toHaveProperty("persona");
  });
});
