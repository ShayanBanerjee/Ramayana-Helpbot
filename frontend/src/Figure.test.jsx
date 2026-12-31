import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { existsSync, statSync } from "node:fs";
import AuraCleaning, { dayStr } from "./AuraCleaning";
import Prose from "./Prose";
import Sabha from "./Sabha";
import { AGENTS } from "./agentsData";
import { plain } from "./AnswerActions";
import { branches, readFigure } from "./Figure";
import { frameFor } from "./MapFigure";
import { splitFollowUps } from "./answerText";
import { CHANTS } from "./chants";
import { drawRound } from "./tanpura";
import { MAP_H, MAP_W, SACRED_PLACES, at } from "./sacredGeography";

const TREE = "```tree\ntitle: Ravana's family\n- Pulastya | the sage\n  - Vishrava\n    - Kubera | lord of riches\n    - Ravana | the Ten-necked\n```";

describe("drawings in an answer", () => {
  it("draws a tree, and gives each child its own parent", () => {
    render(<Prose>{`Told.\n\n${TREE}\n\nMore.`}</Prose>);
    expect(screen.getByRole("figure", { name: "Family tree: Ravana's family" })).toBeInTheDocument();
    const parent = screen.getByText("Vishrava").closest("li");
    expect(parent).toContainElement(screen.getByText("Ravana"));
    expect(parent).not.toContainElement(screen.getByText("Pulastya"));
    expect(screen.getByText("More.")).toBeInTheDocument();
    expect(document.querySelector("pre")).toBeNull();
  });

  it("survives a jump in depth and rows that go back up", () => {
    const { rows } = readFigure("- A\n      - B\n  - C\n- D");
    const tree = branches(rows);
    expect(tree.map((n) => n.label)).toEqual(["A", "D"]);
    expect(tree[0].children.map((n) => n.label)).toEqual(["B", "C"]);
  });

  it("draws a timeline while it is still being written, at every length", () => {
    const text = "Told.\n\n```timeline\ntitle: The war\n- The bridge | Nala builds it.\n- The siege | The gates are held.\n```\n\nEnd.";
    for (let n = 0; n <= text.length; n += 3) {
      const { unmount } = render(<Prose>{text.slice(0, n)}</Prose>);
      unmount();
    }
    render(<Prose>{text}</Prose>);
    expect(document.querySelectorAll(".timeline li").length).toBe(2);
  });

  it("puts stops on the map, once each, and skips a place it doesn't know", async () => {
    render(<Prose>{"```map\ntitle: The road\n- ayodhya | He leaves.\n- atlantis | No.\n- lanka | The war.\n- ayodhya | He returns.\n```"}</Prose>);
    expect(await screen.findByRole("img", { name: "Map with Ayodhya, Lanka" })).toBeInTheDocument();
    expect(document.querySelectorAll(".mapSketch circle").length).toBe(2);
    expect(document.querySelectorAll(".mapStops li").length).toBe(3);
    expect(screen.queryByText("atlantis")).toBeNull();
  });

  it("frames any pair of places inside the painted map", () => {
    for (const a of SACRED_PLACES) for (const b of SACRED_PLACES) {
      const f = frameFor([at(a), at(b)]);
      expect(f.x >= 0 && f.y >= 0 && f.x + f.w <= MAP_W + 0.01 && f.y + f.h <= MAP_H + 0.01, `${a.id} ${b.id}`).toBe(true);
      for (const p of [at(a), at(b)]) expect(p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h, `${a.id} ${b.id}`).toBe(true);
    }
  });

  it("leaves other code alone, and is not copied or read aloud", () => {
    render(<Prose>{"```js\nlet x;\n```"}</Prose>);
    expect(document.querySelector("pre code")).toHaveTextContent("let x;");
    expect(plain(`Told.\n\n${TREE}\n\nMore.`)).toBe("Told.\n\nMore.");
    expect(plain("Told.\n\n```tree\n- A")).toBe("Told.");
    const { answer, followUps } = splitFollowUps(`Told.\n\n${TREE}\n\n## You might also ask\n- Why?`);
    expect(answer).toContain("- Ravana | the Ten-necked");
    expect(followUps).toEqual(["Why?"]);
  });
});

describe("the Sabha", () => {
  it("sets the four guides who draw apart, and says what each draws", () => {
    render(<Sabha onClose={() => {}} onSelect={() => {}} onAsk={() => {}} />);
    expect(AGENTS.filter((a) => a.draws).length).toBe(4);
    for (const a of AGENTS.filter((g) => g.draws)) expect(screen.getByText(`Answers with ${a.draws}`)).toBeInTheDocument();
  });
});

describe("Daily Aura Cleaning", () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });

  const sound = (play = () => Promise.resolve()) => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    return vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  };

  it("has every recording, tuned", () => {
    for (const c of CHANTS) {
      expect(existsSync(`public${c.src}`), c.src).toBe(true);
      expect(statSync(`public${c.src}`).size, c.src).toBeGreaterThan(100000);
      expect(c.sa > 100 && c.sa < 200 && c.voice, c.id).toBeTruthy();
    }
  });

  it("keeps time by the clock, finishes, and lights the flame", async () => {
    vi.useFakeTimers();
    const play = sound();
    render(<AuraCleaning onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "5 min" }));
    fireEvent.click(screen.getByRole("radio", { name: /Guru Stotram/ }));
    fireEvent.click(screen.getByRole("button", { name: "Begin" }));
    expect(play).toHaveBeenCalled();
    expect(document.querySelector("audio").getAttribute("src")).toContain("guru_stotram");
    await act(async () => { vi.setSystemTime(Date.now() + 240000); vi.advanceTimersByTime(500); }); // a hidden tab ticks rarely
    expect(screen.getByRole("timer").textContent).toMatch(/^(1:00|0:59)/);
    await act(async () => { vi.advanceTimersByTime(61000); });
    expect(screen.getByText(/Session complete/)).toBeInTheDocument();
    expect(screen.getByText(/^1 day in a row/)).toBeInTheDocument();
    const calls = play.mock.calls.length;
    fireEvent.ended(document.querySelector("audio"));
    expect(play.mock.calls.length).toBe(calls); // a late event doesn't start it again
  });

  it("moves to the next voice after its repeats, or stays with the one chosen", () => {
    sound();
    render(<AuraCleaning onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Begin" }));
    const audio = document.querySelector("audio");
    for (let i = 0; i < CHANTS[0].repeat - 1; i++) fireEvent.ended(audio);
    expect(audio.getAttribute("src")).toBe(CHANTS[0].src);
    fireEvent.ended(audio);
    expect(audio.getAttribute("src")).toBe(CHANTS[1].src);
  });

  it("says so when the sound can't start, and counts nothing", async () => {
    sound(() => Promise.reject(new DOMException("no", "NotSupportedError")));
    render(<AuraCleaning onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Begin" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not start");
    expect(screen.getByRole("button", { name: "Begin" })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it("uses the reader's own day", () => {
    expect(dayStr(new Date(2027, 0, 5, 0, 30))).toBe("2027-01-05");
  });

  it("makes a tanpura round that loops without a click", () => {
    const r = drawRound(125, true);
    const steps = r.slice(1, 4000).reduce((m, v, i) => Math.max(m, Math.abs(v - r[i])), 0);
    expect(Math.abs(r[0] - r[r.length - 1])).toBeLessThanOrEqual(steps * 1.5);
    expect(r.every((v) => Math.abs(v) <= 1)).toBe(true);
  });
});
