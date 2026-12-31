import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Connections, Controls, Database, Finance, LiveStrip, People, Stories, Workflow } from "./DashPanels";
import { Count } from "./dashParts";
import { STORIES } from "./stories";
import api from "./api";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));
beforeEach(() => vi.clearAllMocks());

const PERSON = {
  id: 3, name: "Lava", email: "lava@example.com", questions: 1, plan: "free", is_admin: false, closed: false, managed_in_env: false,
  joined: "2026-12-01T00:00:00", last_seen: null, has_password: true, identities: [], pro_until: null, usage: { used: 1, limit: 20, period: "day" },
};

describe("People", () => {
  beforeEach(() => {
    api.adminPeople.mockResolvedValue({ data: { total: 1, pages: 1, people: [PERSON] } });
    api.adminPerson.mockResolvedValue({ data: { by_day: {}, guides: [], up: 0, down: 0, sessions: [], visits: [], paid: 0 } });
  });

  it("gives Pro and shows a one-time link", async () => {
    render(<People />);
    fireEvent.click(await screen.findByRole("button", { name: /Lava/ }));
    fireEvent.submit(screen.getByLabelText(/Give Pro for/).closest("form"));
    await waitFor(() => expect(api.adminChangePerson).toHaveBeenCalledWith(3, { action: "grant", days: 30 }));
    api.adminChangePerson.mockResolvedValueOnce({ data: { link: "https://x/#reset=abc" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Make a reset link" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Make a reset link" }));
    expect(await screen.findByText("https://x/#reset=abc")).toBeInTheDocument();
  });

  it("deletes only once the address is typed out", async () => {
    render(<People />);
    fireEvent.click(await screen.findByRole("button", { name: /Lava/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete…" }));
    const sure = screen.getByRole("button", { name: "Delete this account" });
    expect(sure).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/can't be undone/), { target: { value: PERSON.email } });
    expect(sure).toBeEnabled();
  });
});

describe("Controls and Stories", () => {
  const SETTINGS = { settings: [
    { key: "paused", group: "Site", label: "Pause", help: "", type: "bool", value: false },
    { key: "price", group: "Pro", label: "Price", help: "A month.", type: "int", value: 299, default: 299, min: 49, max: 5000, unit: "₹" },
    { key: "featured", group: "Site", label: "Featured", type: "str", value: STORIES[3].id, max: 500 },
  ] };

  it("saves a change, and puts the old value back if it is refused", async () => {
    api.adminSettings.mockResolvedValue({ data: SETTINGS });
    api.adminSaveSettings.mockResolvedValueOnce({ data: SETTINGS });
    render(<Controls />);
    fireEvent.click(await screen.findByRole("switch", { name: "Pause" }));
    await waitFor(() => expect(api.adminSaveSettings).toHaveBeenCalledWith({ paused: true }));
    api.adminSaveSettings.mockRejectedValueOnce({ response: { data: { error: "Too low." } } });
    const price = screen.getByLabelText(/Price/);
    fireEvent.change(price, { target: { value: "50" } });
    fireEvent.submit(price.closest("form"));
    expect(await screen.findByText("Too low.")).toBeInTheDocument();
    expect(price).toHaveValue(299);
  });

  it("pins and unpins stories", async () => {
    api.adminSettings.mockResolvedValue({ data: SETTINGS });
    api.adminSaveSettings.mockResolvedValue({ data: SETTINGS });
    render(<Stories />);
    const pins = await screen.findAllByRole("button", { name: /Pin$/ });
    fireEvent.click(pins[0]);
    await waitFor(() => expect(api.adminSaveSettings.mock.calls[0][0].featured.split(",")).toHaveLength(2));
  });
});

describe("the other panels", () => {
  it("draws each from what the server sends", async () => {
    const live = { writing: 1, slots: 8, readers: 2, hour: 4, ready: true, passages: 29000, model: "gpt-6-luna", provider: "openai" };
    api.adminLive.mockResolvedValue({ data: live });
    const stage = (name) => ({ stage: name, median: 1.2, p95: 4, count: 3 });
    api.adminWorkflow.mockResolvedValue({ data: { live, stages: ["listen", "read", "write", "first_word"].map(stage), answers: 3, failed: 1, cached: 1, failures: [], latest: [] } });
    api.adminFinance.mockResolvedValue({ data: {
      gross: 299, net: 253.4, tax: 45.6, fees: 10.8, server: 900, model_cost: 12, profit: -669, margin: -2.6, target: 0.4, subscribers: 1, subscribers_needed: 9,
      cost_per_answer: 0.06, measured: false, plan: { price: 299, tax: 45.6, fee: 10.8, worst_cost: 129, worst_profit: 113, worst_margin: 0.45, typical_margin: 0.7 },
      lowest_price: 249, by_day: { "2026-12-31": { revenue: 299, model: 12 } }, models: [], unpriced: [], assumptions: { enough_answers: 50, credit_usd: 0.0007, typical_use: 0.35 } } });
    api.adminDatabase.mockResolvedValue({ data: { bytes: 2097152, engine: "SQLite", keep: 10, backups: [], tables: [{ name: "users", rows: 4 }] } });
    api.adminTable.mockResolvedValue({ data: { columns: ["id", "email"], rows: [[1, "a@b.c"]] } });
    api.adminConnections.mockResolvedValue({ data: { connections: [{ id: "google", name: "Google", on: false, note: "", missing: ["GOOGLE_CLIENT_ID"], addresses: [["Redirect", "https://x/cb"]], console: null }] } });
    render(<><LiveStrip /><Workflow days={30} /><Finance days={30} /><Database /><Connections /></>);
    expect(await screen.findByText(/readers in 15 minutes/)).toBeInTheDocument();
    expect(await screen.findByText(/45% margin even if a subscriber uses every credit/)).toBeInTheDocument();
    expect(await screen.findByText("a@b.c")).toBeInTheDocument();
    expect(await screen.findByText("GOOGLE_CLIENT_ID")).toBeInTheDocument();
    expect(screen.getAllByText("−₹669")).toHaveLength(2);
  });

  it("counts up to the figure without losing what is written round it", () => {
    render(<Count value="₹1,299" />);
    expect(screen.getByLabelText("₹1,299")).toHaveTextContent("₹1,299"); // jsdom has no matchMedia, so it stands still
  });
});
