import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";
import AnswerActions, { plain } from "./AnswerActions";
import Discover from "./Discover";
import Palette from "./Palette";
import Plans from "./Plans";
import Settings from "./Settings";
import { STORIES, storiesFor } from "./stories";
import { SCHOLARS, UNIVERSE } from "./universeData";
import { SCIENCE } from "./scienceData";
import api from "./api";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));

const USER = { id: 1, name: "Sita Devi", email: "sita@example.com", plan: "free", has_password: true, identities: ["google"], prefs: {} };
const LOOK = { theme: "light", textSize: "normal", manuscript: false, calm: false, veil: 0.5 };
const USAGE = { limit: 20, used: 5, remaining: 15, period: "day", resets: "2027-01-01T00:00:00", unlimited: false };
const PLANS = {
  guest_limit: 5, member_daily: 20, pro_monthly: 2000, price_inr: 299, can_buy: true, modes: { council: 4, sabha: 7 },
  choices: [{ id: "quick", name: "Quick", credits: 1, blurb: "Fast" }, { id: "deep", name: "Deep", credits: 10, blurb: "For the hardest questions" }],
  mine: { usage: USAGE, until: null, renews: false },
};
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.site.mockResolvedValue({ data: { choices: PLANS.choices, providers: { google: true }, guest_limit: 5, member_daily: 20 } });
  api.conversations.mockResolvedValue({ data: { conversations: [], guest: null, usage: USAGE } });
});

describe("stories", () => {
  it("gives every story its turn, with the pinned ones leading", () => {
    const days = Math.ceil(STORIES.length / 5) + 1;
    const seen = new Set();
    for (let d = 0; d < days; d++) storiesFor(5, [], new Date(2027, 0, 1 + d, 12)).forEach((s) => seen.add(s.id));
    expect(seen.size).toBe(STORIES.length);
    const day = storiesFor(5, [STORIES[7].id, "library:gone"]);
    expect(day[0]).toBe(STORIES[7]);
    expect(new Set(day).size).toBe(5);
  });

  it("puts a real finding beside each tale of the sky, and a link to every book", () => {
    for (const u of UNIVERSE) {
      expect(u.cite, u.id).toBeTruthy();
      if (u.science) expect(SCIENCE.some((s) => s.id === u.science), u.id).toBe(true);
    }
    for (const b of SCHOLARS) expect(b.url, b.id).toMatch(/^https:\/\//);
  });

  it("opens a tale and asks about it", () => {
    const onAsk = vi.fn();
    render(<Discover initial="universe" onAsk={onAsk} onOpen={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByText(UNIVERSE[1].title).closest("button"));
    click("Ask about this");
    expect(onAsk).toHaveBeenCalledWith(UNIVERSE[1].ask);
  });
});

describe("Settings", () => {
  const open = (initial, props) =>
    render(<Settings initial={initial} user={USER} usage={USAGE} providers={{ google: true, facebook: true }} look={LOOK} onLook={vi.fn()} onUser={vi.fn()} onOpen={vi.fn()} onClose={vi.fn()} onDeleted={vi.fn()} {...props} />);

  it("offers a guest only the look", () => {
    const onLook = vi.fn();
    open(undefined, { user: null, usage: null, onLook });
    expect(screen.queryByRole("button", { name: "Your data" })).not.toBeInTheDocument();
    click("Dark");
    expect(onLook).toHaveBeenCalledWith({ theme: "dark" });
  });

  it("links and unlinks providers, and says why it couldn't", async () => {
    api.activity.mockResolvedValueOnce({ data: { sign_ins: [{ time: "2026-12-31T01:00:00", device: "Chrome on Mac", network: "10.0.0.x" }] } });
    api.disconnect.mockRejectedValueOnce({ response: { data: { error: "Set a password first." } } });
    open("security");
    expect(screen.getByRole("link", { name: "Connect" })).toHaveAttribute("href", "/api/auth/facebook?link=1");
    expect(await screen.findByText("Chrome on Mac")).toBeInTheDocument();
    click("Disconnect");
    expect(await screen.findByText("Set a password first.")).toBeInTheDocument();
  });

  it("deletes the account only with the password", async () => {
    const onDeleted = vi.fn();
    open("data", { onDeleted });
    click("Delete");
    const form = screen.getByText("Delete everything").closest("form");
    expect(screen.getByRole("button", { name: "Delete everything" })).toBeDisabled();
    fireEvent.change(form.querySelector("input"), { target: { value: "supersecret" } });
    fireEvent.submit(form);
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(api.deleteMe).toHaveBeenCalledWith({ password: "supersecret" });
  });
});

describe("Plans", () => {
  it("shows what is left, what things cost, and asks guests to join first", async () => {
    api.plans.mockResolvedValue({ data: { ...PLANS, mine: null } });
    const onSignIn = vi.fn();
    const { unmount } = render(<Plans user={null} onSignIn={onSignIn} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Become Pro" }));
    expect(onSignIn).toHaveBeenCalled();
    expect(api.checkout).not.toHaveBeenCalled();
    unmount();

    api.plans.mockResolvedValue({ data: { ...PLANS, can_buy: false } });
    render(<Plans user={USER} onSignIn={onSignIn} onClose={vi.fn()} />);
    expect(await screen.findByText(/15 of 20 credits left today/)).toBeInTheDocument();
    expect(screen.getByText(/Not on sale yet/)).toBeInTheDocument();
    expect(screen.getByText("× 10")).toBeInTheDocument();
  });
});

describe("Palette", () => {
  it("finds places without their accents, old conversations, and always lets you ask", async () => {
    api.search.mockResolvedValue({ data: { found: [{ conversation: "abc", text: "Tell me of Hanuman" }, { conversation: "abc", text: "Hanuman again" }] } });
    const onOpen = vi.fn();
    const onAsk = vi.fn();
    render(<Palette rooms={[{ label: "Plans", open: { plans: true } }]} onOpen={onOpen} onAsk={onAsk} onConversation={vi.fn()} onClose={vi.fn()} />);
    const box = screen.getByRole("combobox");
    fireEvent.change(box, { target: { value: "hanuman" } });
    expect(await screen.findByText("Tell me of Hanuman")).toBeInTheDocument();
    expect(screen.queryByText("Hanuman again")).not.toBeInTheDocument(); // a conversation is listed once
    fireEvent.change(box, { target: { value: "trishanku" } });
    expect(screen.getByText("The king who hangs in the sky")).toBeInTheDocument(); // named only in what it asks
    fireEvent.change(box, { target: { value: "hanuman" } });
    fireEvent.keyDown(box, { key: "ArrowUp" }); // round to the last: the question itself
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onAsk).toHaveBeenCalledWith("hanuman");
  });
});

describe("the account in the app", () => {
  it("lets only Pro readers choose the model, and sends the choice", async () => {
    api.me.mockResolvedValue({ data: { user: USER } });
    const { unmount } = render(<App />);
    await screen.findByTestId("landingGreeting");
    expect(screen.queryByLabelText("Model")).not.toBeInTheDocument();
    unmount();

    api.me.mockResolvedValue({ data: { user: { ...USER, plan: "pro" } } });
    api.chat.mockResolvedValue({ data: { answer: "Yes.", sources: [] } });
    render(<App />);
    fireEvent.change(await screen.findByLabelText("Model"), { target: { value: "deep" } });
    fireEvent.change(screen.getByPlaceholderText(/^Ask about/), { target: { value: "Why?" } });
    fireEvent.click(screen.getByTitle("Send"));
    await screen.findByText("Yes.");
    expect(api.chat.mock.calls[0][1].model).toBe("deep");
  });

  it("hands the question back and opens the plans when the credits are gone", async () => {
    api.me.mockResolvedValue({ data: { user: USER } });
    api.plans.mockResolvedValue({ data: PLANS });
    api.chat.mockRejectedValueOnce({ response: { status: 429, data: { error: "limit_reached", message: "That was today's last credit.", usage: { ...USAGE, remaining: 0 } } } });
    render(<App />);
    const box = await screen.findByPlaceholderText(/^Ask about/);
    fireEvent.change(box, { target: { value: "One more?" } });
    fireEvent.click(screen.getByTitle("Send"));
    expect(await screen.findByText("That was today's last credit.")).toBeInTheDocument();
    expect(await screen.findByRole("dialog", { name: "Plans" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/^Ask about/)).toHaveValue("One more?");
  });

  it("explains a failed Google sign-in and clears the address", async () => {
    window.history.replaceState(null, "", "/?auth_error=nonsense");
    api.me.mockResolvedValue({ data: { user: null } });
    render(<App />);
    await screen.findByTestId("landingGreeting");
    expect(document.querySelector(".statusBad")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });
});

describe("AnswerActions", () => {
  it("saves, and takes it back if saving fails", async () => {
    api.saveAnswer.mockRejectedValueOnce(new Error());
    render(<AnswerActions message={{ id: 9 }} text="Hello" />);
    fireEvent.click(screen.getByTitle("Save this answer"));
    expect(await screen.findByText(/didn't save/)).toBeInTheDocument();
    expect(screen.getByTitle("Save this answer")).toHaveAttribute("aria-pressed", "false");
  });

  it("copies words, not markup", () => {
    expect(plain("## The *bridge*\n\n![](art:setu)\n\n> **Rama** built it, see [here](https://x.y).")).toBe("The bridge\n\nRama built it, see here.");
  });
});
