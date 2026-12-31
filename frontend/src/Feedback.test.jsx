import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import Feedback from "./Feedback";
import Prose from "./Prose";
import Dashboard from "./Dashboard";
import api from "./api";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));

beforeEach(() => vi.clearAllMocks());

describe("Feedback", () => {
  it("saves the thumb at once and the comment after", async () => {
    api.feedback.mockResolvedValue({});
    render(<Feedback messageId={7} />);
    fireEvent.click(screen.getByRole("button", { name: "Not helpful" }));
    expect(api.feedback).toHaveBeenCalledWith(7, "down", "");
    const box = screen.getByLabelText("Your comment");
    fireEvent.change(box, { target: { value: "Wrong page" } });
    fireEvent.submit(box.closest("form"));
    expect(await screen.findByText(/Thank you/)).toBeInTheDocument();
    expect(api.feedback).toHaveBeenLastCalledWith(7, "down", "Wrong page");
  });

  it("puts the thumb back if saving fails, and takes it off on a second press", async () => {
    api.feedback.mockRejectedValueOnce(new Error()).mockResolvedValue({});
    render(<Feedback messageId={7} initial={{ rating: "up", comment: null }} />);
    const up = screen.getByRole("button", { name: "Helpful" });
    fireEvent.click(up);
    expect(await screen.findByText(/didn't save/)).toBeInTheDocument();
    expect(up).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(up);
    await waitFor(() => expect(up).toHaveAttribute("aria-pressed", "false"));
    expect(api.feedback).toHaveBeenLastCalledWith(7, null, "");
  });
});

describe("Prose", () => {
  it("draws our own paintings and nothing from anywhere else", () => {
    render(<Prose>{"Told.\n\n![](art:ganga)\n\n![x](https://evil.example/a.png) ![](art:nope) ![](art:constructor) ![](/library/vali.jpg)"}</Prose>);
    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute("src", "/library/ganga.jpg");
    expect(screen.getByText("The descent of the Ganga")).toBeInTheDocument();
  });

  it("hides a picture code that is still arriving", () => {
    for (const tail of ["!", "![", "![]", "![](", "![](art:gan"]) {
      const { container, unmount } = render(<Prose>{`Told. ${tail}`}</Prose>);
      expect(container.textContent.trim()).toBe("Told.");
      unmount();
    }
  });
});

const STATS = {
  days: 30, users_total: 4, answers: 3, unanswered: 1, tokens: 1200,
  current: { questions: 30, sessions: 10, readers: 8, questions_per_session: 3, signups: 1, feedback_up: 3, feedback_down: 1, satisfaction: 0.75 },
  previous: { questions: 20, sessions: 10, readers: 0, questions_per_session: 2, signups: 0, feedback_up: 0, feedback_down: 0, satisfaction: null },
  guests: { total: 8, reached_limit: 4, signed_up: 2 },
  questions_by_day: { "2026-12-30": 10, "2026-12-31": 20 }, signups_by_day: { "2026-12-30": 0, "2026-12-31": 1 },
  sessions_by_day: { "2026-12-30": 4, "2026-12-31": 6 }, readers_by_day: { "2026-12-30": 3, "2026-12-31": 5 },
  questions_by_week_hour: Array.from({ length: 168 }, (_, h) => h),
  seconds: { median: 9.2, p95: 21 }, quotes: { checked: 10, missing: 1 },
  intents: [{ name: "ramayana", count: 3 }], modes: [], guides: [{ name: "nyaya", count: 2 }], voices: [], books: [], models: [],
  top_questions: [{ question: "Who is Hanuman?", count: 5 }],
};

describe("Dashboard", () => {
  it("shows the numbers, then finds the sessions behind a question and opens one", async () => {
    api.adminStats.mockResolvedValue({ data: STATS });
    api.adminSessions.mockResolvedValue({
      data: { total: 1, page: 1, pages: 1, sessions: [{ id: 5, reader: { name: "Guest abc", guest: true }, first_question: "Who is Hanuman, really?", started: "2026-12-31T01:00:00", ended: "2026-12-31T01:05:00", questions: 2, up: 0, down: 1, comments: 1, distress: false }] },
    });
    api.adminSession.mockResolvedValue({
      data: { reader: { name: "Guest abc", email: null }, messages: [
        { id: 5, role: "user", content: "Who is Hanuman, really?", ts: "2026-12-31T01:00:00", meta: null, feedback: null },
        { id: 6, role: "assistant", content: "The son of the wind.", ts: "2026-12-31T01:00:09", meta: { agent: "katha", seconds: 9 }, feedback: { rating: "down", comment: "Say more" } },
      ] },
    });
    render(<Dashboard user={{ role: "superuser", powers: [] }} onClose={() => {}} />);
    expect(await screen.findByText(/That is 50% more than the 30 days before/)).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Who is Hanuman?" }));
    fireEvent.click(await screen.findByRole("button", { name: /really/ }));
    expect(api.adminSessions).toHaveBeenCalledWith(expect.objectContaining({ q: "Who is Hanuman?", days: 30 }));
    expect(await screen.findByText("The son of the wind.")).toBeInTheDocument();
    expect(screen.getByText("Say more")).toBeInTheDocument();
  });

  it("draws the count that is chosen, and leads from a problem to where it can be looked at", async () => {
    api.adminStats.mockResolvedValue({ data: { ...STATS, failed: 2, intents: [{ name: "distress", count: 1 }] } });
    api.adminSessions.mockResolvedValue({ data: { total: 0, page: 1, pages: 0, sessions: [] } });
    render(<Dashboard user={{ role: "superuser", powers: [] }} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /^New accounts/ }));
    expect(screen.getByText("New accounts a day")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "1 message from a reader in distress" }));
    await waitFor(() => expect(api.adminSessions).toHaveBeenCalledWith(expect.objectContaining({ show: "distress" })));
  });

  it("shows an admin only what their powers open", async () => {
    api.adminStats.mockClear();
    api.adminAudience.mockResolvedValue({ data: { tiers: [] } });
    api.adminPeople.mockResolvedValue({ data: { total: 0, pages: 0, people: [] } });
    render(<Dashboard user={{ role: "admin", powers: ["readers"] }} onClose={() => {}} />);
    const nav = screen.getByRole("navigation", { name: "Dashboard sections" });
    expect([...nav.querySelectorAll("button")].map((b) => b.textContent.trim())).toEqual(["People", "Restrictions"]);
    expect(api.adminStats).not.toHaveBeenCalled();
    expect(await screen.findByText("Nobody matches.")).toBeInTheDocument();
  });
});
