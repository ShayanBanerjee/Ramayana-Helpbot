import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import AdSlot from "./AdSlot";
import { Audience, Discounts, Restrictions, Tiers } from "./DashPower";
import { People } from "./DashPanels";
import { Week } from "./dashParts";
import { Answer } from "./Exchange";
import Landing from "./Landing";
import Plans from "./Plans";
import { readAnswer } from "./answerText";
import { THREE_LAMPS } from "./lampsData";
import { firstQuote } from "./shareCard";
import api from "./api";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));
beforeEach(() => vi.clearAllMocks());
const button = (name) => screen.getByRole("button", { name });

const WHOLE = `## Answer
Rama shot from hiding.

> A line of verse.

## As a scientist might think
Watch who runs first.

## In today's life
The meeting has already started.

## You might also ask
- Why hide?
- What did Tara say?
- When have I hidden?`;

describe("an answer", () => {
  it("is taken apart into the answer, two reflections and three questions", () => {
    expect(readAnswer(WHOLE)).toEqual({
      answer: "Rama shot from hiding.\n\n> A line of verse.",
      lenses: [{ id: "science", text: "Watch who runs first." }, { id: "today", text: "The meeting has already started." }],
      followUps: ["Why hide?", "What did Tara say?", "When have I hidden?"],
    });
    expect(readAnswer("## Answer\nHalf.\n\n## In today’s life\nThe mee").lenses).toEqual([{ id: "today", text: "The mee" }]);
    expect(readAnswer("Jai Siya Ram!")).toEqual({ answer: "Jai Siya Ram!", lenses: [], followUps: [] });
    expect(readAnswer("## The bow\nOne.\n\n## As a scientist might think\nTwo.\n\n## The bridge\nThree.").answer).toBe("## The bow\nOne.\n\n## The bridge\nThree.");
  });

  it("keeps thinking apart from scripture, groups pages by book, and offers three doors", () => {
    const onAsk = vi.fn(), onLeaf = vi.fn(), onOwn = vi.fn();
    const sources = [{ source_file: "valmiki_ramayana_griffith.pdf", page: 9, relevance: 1 }, { source_file: "agni_puranam_dutt.pdf", page: 3, relevance: 0.4 }, { source_file: "valmiki_ramayana_griffith.pdf", page: 12, relevance: 0.6 }];
    render(<Answer message={{ id: 4, content: WHOLE, sources, meta: { agent: "nyaya" } }} asked="Why did Rama hide?" onAsk={onAsk} onLeaf={onLeaf} onOwn={onOwn} />);
    expect(screen.getByText("3 pages of 2 books")).toBeInTheDocument();
    const thoughts = screen.getByText("Two passing thoughts").closest("details");
    expect(thoughts).not.toHaveAttribute("open"); // folded until somebody asks
    expect(within(thoughts).getByText(/The answer above is what comes from the books/)).toBeInTheDocument();
    thoughts.open = true;
    fireEvent.click(button(/Griffith\), page 12/));
    expect(onLeaf).toHaveBeenCalledWith(2);
    fireEvent.click(button(/From another side/));
    expect(onAsk).toHaveBeenLastCalledWith("What did Tara say?", {});
    fireEvent.click(button("Ask what is really known"));
    expect(onAsk).toHaveBeenLastCalledWith(expect.stringContaining("Why did Rama hide?"), { agent: "vijnana" });
    fireEvent.click(button("Bring my own story"));
    expect(onOwn).toHaveBeenCalled();
  });

  it("finds the line to put on a card", () => {
    expect(firstQuote("Told.\n\n> *Who* are you,\n> stranger?\n\nMore.\n\n> Second.")).toBe("Who are you, stranger?");
    expect(firstQuote("Nothing quoted.")).toBe("");
  });
});

describe("the start page", () => {
  it("shows one line and asks about it", () => {
    const onAsk = vi.fn();
    render(<Landing composer={null} adLevel={2} sponsor={{ text: "A press", link: "https://press.example" }} onAsk={onAsk} onOpen={vi.fn()} />);
    const lamp = THREE_LAMPS[2];
    fireEvent.click(button(lamp.title));
    expect(screen.getByText(lamp.cite)).toBeInTheDocument();
    fireEvent.click(button(/about it$/));
    expect(onAsk).toHaveBeenCalledWith(lamp.ask, { agent: lamp.agent });
    expect(screen.getByRole("link", { name: "A press" })).toHaveAttribute("rel", expect.stringContaining("sponsored"));
  });

  it("never turns a sponsor's odd address into a link", () => {
    render(<AdSlot slot="sidebar" level={1} sponsor={{ text: "Hm", link: "javascript:alert(1)" }} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("Plans with money off", () => {
  const DATA = { guest_limit: 5, member_daily: 20, pro_monthly: 2000, price_inr: 299, can_buy: true, modes: {}, choices: [], mine: null, pro_ads: true, councils: { guest: false }, sale: { percent: 10, price: 269, until: null } };

  it("shows the better of a sale and a code, and pays the price it showed", async () => {
    api.plans.mockResolvedValue({ data: DATA });
    api.useCode.mockResolvedValueOnce({ data: { offer: { code: "STUDENT", percent: 30, price: 209 } } });
    api.checkout.mockRejectedValueOnce({ response: { data: { error: "The price has changed.", changed: true } } });
    render(<Plans user={{ plan: "member" }} onSignIn={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText(/₹269/)).toBeInTheDocument();
    expect(screen.queryByText("Never any advertisements")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Have a code?"), { target: { value: "student" } });
    fireEvent.submit(screen.getByLabelText("Have a code?").closest("form"));
    expect(await screen.findByText(/₹209/)).toBeInTheDocument();
    fireEvent.click(button("Become Pro"));
    expect(await screen.findByText("The price has changed.")).toBeInTheDocument();
    expect(api.checkout).toHaveBeenCalledWith(209, "STUDENT");
  });

  it("gives a gift at once", async () => {
    api.plans.mockResolvedValue({ data: DATA });
    api.useCode.mockResolvedValueOnce({ data: { offer: { gift_days: 30 }, user: { plan: "pro" } } });
    const onUser = vi.fn();
    render(<Plans user={{ plan: "member" }} onUser={onUser} onSignIn={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText("Have a code?"), { target: { value: "DIWALI26" } });
    fireEvent.submit(screen.getByLabelText("Have a code?").closest("form"));
    expect(await screen.findByText(/30 days of Pro are yours/)).toBeInTheDocument();
    expect(onUser).toHaveBeenCalledWith({ plan: "pro" });
  });
});

describe("the superuser's powers", () => {
  it("keeps guests in one row until it is opened, then restricts an address", async () => {
    api.adminAudience.mockResolvedValue({ data: { tiers: [{ tier: "guest", questions: 6, readers: 3, addresses: 2 }, { tier: "member", questions: 2, readers: 1, accounts: 4 }, { tier: "pro", questions: 0, readers: 0, accounts: 0 }] } });
    api.adminGuests.mockResolvedValue({ data: { total: 1, page: 1, pages: 1, keep_days: 30, guests: [{ key: "k1", address: "203.0.113.7", devices: ["Chrome on Mac"], times: 3, questions: 6, sessions: 2, joined: 0, restriction: null, last_seen: "2026-12-31T01:00:00" }] } });
    api.adminGuest.mockResolvedValue({ data: { by_day: { "2026-12-31": 6 }, sessions: [{ id: 9, first_question: "Who is Rama?", ended: "2026-12-31T01:00:00", questions: 2 }], visits: [] } });
    const onSession = vi.fn(), onShow = vi.fn();
    render(<Audience days={30} onSession={onSession} onShow={onShow} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Members/ }));
    expect(onShow).toHaveBeenCalledWith("member");
    expect(api.adminGuests).not.toHaveBeenCalled();
    fireEvent.click(button(/^Guests/));
    fireEvent.click(await screen.findByRole("button", { name: /203\.0\.113\.7/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Who is Rama/ }));
    expect(onSession).toHaveBeenCalledWith(9);
    fireEvent.click(button("Restrict this address…"));
    fireEvent.submit(screen.getByLabelText("Address").closest("form"));
    await waitFor(() => expect(api.adminRestrict).toHaveBeenCalledWith({ address: "203.0.113.7", covers: "guests", days: 30, reason: "" }));
  });

  it("does one thing to everybody ticked", async () => {
    const one = (id, name) => ({ id, name, email: `${name}@example.com`, questions: 0, plan: "member", identities: [], usage: { used: 0, limit: 20, period: "day" } });
    api.adminPeople.mockResolvedValue({ data: { total: 2, pages: 1, people: [one(1, "Lava"), one(2, "Kusha")] } });
    api.adminChangePeople.mockResolvedValueOnce({ data: { done: 2, skipped: 0 } });
    render(<People />);
    fireEvent.click(await screen.findByLabelText("Choose Lava"));
    fireEvent.click(screen.getByLabelText("Choose Kusha"));
    fireEvent.change(screen.getByLabelText("What to do"), { target: { value: "restrict" } });
    fireEvent.submit(screen.getByLabelText("What to do").closest("form"));
    expect(await screen.findByText("Done for 2.")).toBeInTheDocument();
    expect(api.adminChangePeople).toHaveBeenCalledWith({ ids: [1, 2], action: "restrict", days: 30 });
  });

  it("lifts a restriction", async () => {
    api.adminRestrictions.mockResolvedValue({ data: { restrictions: [{ id: 5, network: "203.0.113.0/24", covers: "everyone", until: null, reason: "flood", over: false }] } });
    render(<Restrictions />);
    fireEvent.click(await screen.findByRole("button", { name: "Lift" }));
    await waitFor(() => expect(api.adminLift).toHaveBeenCalledWith(5));
  });

  it("sets advertisements for one tier or for all of them", async () => {
    const choices = [{ value: 0, label: "None" }, { value: 1, label: "Sidebar" }];
    const ads = ["guest", "member", "pro"].map((tier) => ({ key: `ads_${tier}`, label: "Advertisements", tier, type: "int", value: 0, default: 0, choices, help: "" }));
    api.adminSettings.mockResolvedValue({ data: { settings: ads } });
    api.adminSaveSettings.mockResolvedValue({ data: { settings: ads } });
    render(<Tiers onDiscounts={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText("Advertisements, Members"), { target: { value: "1" } });
    await waitFor(() => expect(api.adminSaveSettings).toHaveBeenCalledWith({ ads_member: 1 }));
    await waitFor(() => expect(screen.getByLabelText("The same for all")).toBeEnabled());
    fireEvent.change(screen.getByLabelText("The same for all"), { target: { value: "1" } });
    await waitFor(() => expect(api.adminSaveSettings).toHaveBeenLastCalledWith({ ads_guest: 1, ads_member: 1, ads_pro: 1 }));
  });

  it("warns before a discount that would lose money", async () => {
    api.adminDiscounts.mockResolvedValue({ data: { discounts: [], price: 299, can_buy: true } });
    api.adminDiscountOutlook.mockResolvedValue({ data: { price: 60, typical_margin: 0.1, worst_margin: -1.4, worst_profit: -72, target: 0.4 } });
    render(<Discounts />);
    fireEvent.change(await screen.findByLabelText("Percent off"), { target: { value: "80" } });
    const tick = await screen.findByRole("checkbox");
    expect(button("Start the discount")).toBeDisabled();
    fireEvent.click(tick);
    api.adminAddDiscount.mockResolvedValueOnce({ data: { discounts: [], price: 299, can_buy: true } });
    fireEvent.submit(tick.closest("form"));
    await waitFor(() => expect(api.adminAddDiscount).toHaveBeenCalledWith({ code: null, days: 14, max_uses: null, percent: 80, anyway: true }));
  });

  it("reads the week on the viewer's own clock", () => {
    const counts = Array(168).fill(0);
    counts[0] = 7; // Monday, 00:00 UTC
    render(<Week title="When" counts={counts} unit="questions" />);
    const shift = Math.round(-new Date().getTimezoneOffset() / 60);
    const day = ["Sunday", "Monday"][shift < 0 ? 0 : 1];
    expect(screen.getAllByText(`${day}, ${String((shift + 24) % 24).padStart(2, "0")}:00`).length).toBeGreaterThan(0);
  });
});
