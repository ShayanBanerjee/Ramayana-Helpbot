import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { existsSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";
import api from "./api";
import AtmaVichara from "./AtmaVichara";
import Granthalaya from "./Granthalaya";
import Manuscript from "./Manuscript";
import Sabha from "./Sabha";
import { agentById } from "./agentsData";
import { ART, KOSHAS, LIBRARY, artUrl } from "./libraryData";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("library data", () => {
  it("only points at guides and artwork that exist", () => {
    for (const e of LIBRARY) {
      if (e.image) expect(ART[e.image], e.id).toBeTruthy();
      for (const o of e.openQuestions) expect(agentById(o.agent), o.q).toBeTruthy();
      for (const v of e.voices) expect(v.cite, e.id).toBeTruthy();
    }
    for (const id of Object.keys(ART)) expect([artUrl(id), artUrl(id, true)].every((u) => existsSync("public" + u)), id).toBe(true);
  });
});

describe("Granthalaya", () => {
  it("opens Jaya and Vijaya from Origins and can put the question to the council", () => {
    const onAsk = vi.fn();
    const onClose = vi.fn();
    render(<Granthalaya onAsk={onAsk} onClose={onClose} />);
    click("Origins");
    click(/Jaya and Vijaya at Vishnu's door/);
    expect(screen.getByRole("heading", { name: "The seventh gate" })).toBeInTheDocument();
    click(/Ask the council of three/);
    expect(onAsk).toHaveBeenCalledWith(LIBRARY.find((e) => e.id === "jaya-vijaya").question, { council: true });
    expect(onClose).toHaveBeenCalled();
  });
});

describe("AtmaVichara", () => {
  it("sets aside every sheath, then hands the question to Atman", () => {
    const onAsk = vi.fn();
    render(<AtmaVichara onAsk={onAsk} onClose={() => {}} />);
    KOSHAS.forEach(() => click("Not this"));
    expect(screen.getByRole("heading", { name: "What is left?" })).toBeInTheDocument();
    click(/Ask Atman/);
    expect(onAsk).toHaveBeenCalledWith(expect.stringContaining("Who am I"), { agent: "atman" });
  });
});

describe("Manuscript", () => {
  it("turns leaves, explains a withheld passage and closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <Manuscript
        sources={[
          { source_file: "a.pdf", page: 7, passage: "Verse one" },
          { source_file: "b.pdf", page: 9, passage: null },
        ]}
        displayName={(f) => f}
        onClose={onClose}
      />,
    );
    expect(screen.getByText("Verse one")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Next leaf"));
    expect(screen.getByText(/full text isn't shown here/)).toBeInTheDocument();
    expect(screen.getByTitle("Next leaf")).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});

describe("Sabha", () => {
  it("reports the chosen guide", () => {
    const onSelect = vi.fn();
    render(<Sabha selected={null} onSelect={onSelect} onAsk={() => {}} onClose={() => {}} />);
    click(/Choose Maithili/);
    expect(onSelect).toHaveBeenCalledWith("maithili");
  });
});

describe("guides in the app", () => {
  beforeEach(() => {
    localStorage.clear();
    api.me.mockResolvedValue({ data: { user: null } });
    api.conversations.mockResolvedValue({ data: { conversations: [], guest: { remaining: 5, limit: 5 } } });
  });

  it("sends the council choice with the question, then shows each view", async () => {
    api.chat.mockResolvedValue({
      data: {
        answer: "They differ.",
        sources: [],
        meta: { council: [{ agent: "nyaya", view: "Case for Vali" }, { agent: "atman", view: "One Self" }] },
      },
    });
    render(<App />);
    const chatBox = await screen.findByPlaceholderText(/^Ask about/);
    click("Sabha of guides");
    fireEvent.click(await screen.findByRole("button", { name: /Convene the council/ })); // the room loads when opened
    fireEvent.change(chatBox, { target: { value: "Was it just?" } });
    fireEvent.click(document.querySelector(".sendBtn"));
    await waitFor(() => expect(api.chat).toHaveBeenCalledWith("Was it just?", expect.objectContaining({ mode: "council" }), expect.any(Function)));
    expect(await screen.findByText("Case for Vali")).toBeInTheDocument();
    click("Atman");
    expect(screen.getByText("One Self")).toBeInTheDocument();
  });

  it("remembers manuscript mode", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("switch", { name: /Manuscript mode/ }));
    expect(document.documentElement).toHaveAttribute("data-manuscript");
    expect(localStorage.getItem("ramayana_helpbot_manuscript")).toBe("on");
  });
});
