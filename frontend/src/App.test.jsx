import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";
import api from "./api";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));

const USER = { id: 1, name: "Sita Devi", email: "sita@example.com", avatar_url: null };

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("lets an anonymous visitor start chatting immediately as a guest", async () => {
    api.me.mockResolvedValueOnce({ data: { user: null } });
    api.conversations.mockResolvedValueOnce({
      data: { conversations: [], guest: { remaining: 5, limit: 5 } },
    });
    render(<App />);

    // No login wall — straight into the landing/chat screen.
    expect(await screen.findByTestId("landingGreeting")).toBeInTheDocument();
    expect(screen.queryByTestId("authSubmit")).not.toBeInTheDocument();
    expect(screen.getByTestId("guestCounterTopbar")).toHaveTextContent("5/5 free");
  });

  it("shows the landing screen with suggestion chips once authenticated", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [] } });
    render(<App />);

    expect(await screen.findByTestId("landingGreeting")).toBeInTheDocument();
    expect(screen.getByText(/who is hanuman/i)).toBeInTheDocument();
    expect(screen.getByText(USER.email)).toBeInTheDocument();
  });

  it("opens on a clean page after a reload, with older conversations under Recent", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValue({
      data: { conversations: [{ id: "abc12345", title: "Who is Hanuman?", ts: "2026-01-01T00:00:00" }], guest: null },
    });
    api.history.mockResolvedValueOnce({
      data: {
        messages: [
          { role: "user", content: "Who is Hanuman?", sources: [], ts: "2026-01-01T00:00:00" },
          {
            role: "assistant",
            content: "Hanuman is a devoted vanara.",
            sources: [{ source_file: "ramayana.pdf", page: 5, relevance: 0.91 }],
            ts: "2026-01-01T00:00:01",
          },
        ],
      },
    });
    render(<App />);

    expect(await screen.findByTestId("landingGreeting")).toBeInTheDocument();
    expect(api.history).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByTitle("Who is Hanuman?")); // under Recent
    expect(await screen.findByText(/hanuman is a devoted vanara/i)).toBeInTheDocument();
    expect(screen.getByTitle("91% match")).toBeInTheDocument();

    // Asking again continues that conversation; "New conversation" leaves it.
    api.chat.mockResolvedValue({ data: { answer: "Yes.", sources: [] } });
    const ask = (text) => {
      fireEvent.change(screen.getByPlaceholderText(/^Ask about/), { target: { value: text } });
      fireEvent.click(screen.getByTitle("Send"));
    };
    ask("Is he a god?");
    await screen.findByText("Yes.");
    expect(api.chat.mock.calls[0][1].conversation_id).toBe("abc12345");

    fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.getByTestId("landingGreeting")).toBeInTheDocument();
    ask("Who is Sita?");
    await screen.findByText("Yes.");
    expect(api.chat.mock.calls[1][1].conversation_id).not.toBe("abc12345");
  });

  it("deletes only the conversation on screen", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValue({ data: { conversations: [], guest: null } });
    api.chat.mockResolvedValueOnce({ data: { answer: "Hello.", sources: [] } });
    api.clearChat.mockResolvedValueOnce({});
    render(<App />);
    fireEvent.click((await screen.findByText(/who is hanuman/i)).closest("button"));
    await screen.findByText("Hello.");
    fireEvent.click(screen.getByTitle("Delete this conversation"));
    expect(await screen.findByTestId("landingGreeting")).toBeInTheDocument();
    expect(api.clearChat).toHaveBeenCalledWith(api.chat.mock.calls[0][1].conversation_id);
  });

  it("shows the reason the backend gives when it can't answer", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValue({ data: { conversations: [], guest: null } });
    api.chat.mockRejectedValueOnce({ response: { status: 503, data: { error: "busy", message: "Many readers are asking at once." } } });
    render(<App />);
    fireEvent.click((await screen.findByText(/who is hanuman/i)).closest("button"));
    expect(await screen.findByText(/Many readers are asking at once/)).toBeInTheDocument();
  });

  it("sends a suggestion chip prompt and renders the grounded answer", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [] } });
    api.chat.mockResolvedValueOnce({
      data: {
        answer: "Hanuman is Rama's devoted companion.",
        sources: [{ source_file: "ramayana.pdf", page: 3, relevance: 0.8 }],
      },
    });

    const user = userEvent.setup();
    render(<App />);

    const chip = await screen.findByText(/who is hanuman/i);
    await user.click(chip.closest("button"));

    expect(api.chat).toHaveBeenCalledWith(expect.stringMatching(/who is hanuman/i), expect.objectContaining({ conversation_id: expect.any(String), suggested: true }), expect.any(Function));
    expect(await screen.findByText(/hanuman is rama's devoted companion/i)).toBeInTheDocument();
  });

  it("logs out and returns to guest mode rather than a forced login wall", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [], guest: null } });
    api.logout.mockResolvedValueOnce({});
    api.conversations.mockResolvedValueOnce({
      data: { conversations: [], guest: { remaining: 5, limit: 5 } },
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByTestId("landingGreeting");
    await user.click(screen.getByTitle(/log out/i));

    expect(api.logout).toHaveBeenCalled();
    expect(await screen.findByTestId("landingGreeting")).toBeInTheDocument();
    expect(screen.getByText(/log in \/ sign up/i)).toBeInTheDocument();
  });

  it("toggles the theme attribute on the document root", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [] } });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByTestId("landingGreeting");
    const toggle = screen.getByText(/dark mode|light mode/i);
    await user.click(toggle);

    expect(document.documentElement.getAttribute("data-theme")).toMatch(/light|dark/);
    expect(localStorage.getItem("ramayana_helpbot_theme")).toMatch(/light|dark/);
  });

  it("persists the background-intensity slider value", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [] } });
    render(<App />);

    await screen.findByTestId("landingGreeting");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(await screen.findByRole("button", { name: "Look and reading" }));
    const slider = screen.getByRole("slider");
    fireEvent.change(slider, { target: { value: "0.2" } });

    await waitFor(() => expect(localStorage.getItem("ramayana_helpbot_veil")).toBe("0.2"));
  });

  it("opens the Sanskrit shloka library from the sidebar and asks the chatbot from a card", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [] } });
    api.chat.mockResolvedValueOnce({
      data: { answer: "This verse teaches humble service.", sources: [] },
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByTestId("landingGreeting");
    await user.click(screen.getByText(/sanskrit shlokas/i));

    expect(await screen.findByText("Sanskrit Shloka Library")).toBeInTheDocument();

    await user.click(screen.getAllByText(/ask about this/i)[0]);

    // The library closes and the question reaches the chatbot.
    expect(screen.queryByText("Sanskrit Shloka Library")).not.toBeInTheDocument();
    expect(api.chat).toHaveBeenCalledWith(expect.stringContaining("shloka"), expect.objectContaining({ conversation_id: expect.any(String) }), expect.any(Function));
    expect(await screen.findByText(/this verse teaches humble service/i)).toBeInTheDocument();
  });

  it("opens the Prompt Library from the sidebar and asks the chatbot from a card", async () => {
    api.me.mockResolvedValueOnce({ data: { user: USER } });
    api.conversations.mockResolvedValueOnce({ data: { conversations: [] } });
    api.chat.mockResolvedValueOnce({
      data: { answer: "Hanuman's devotion teaches selfless service.", sources: [] },
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByTestId("landingGreeting");
    await user.click(screen.getByTitle("Menu"));
    expect(document.querySelector(".sidebar")).toHaveClass("open");
    await user.click(screen.getByText(/prompt library/i));
    expect(document.querySelector(".sidebar")).not.toHaveClass("open"); // or it covers the page on a phone

    // "Prompt Library" (and "Who is Hanuman") also appear behind the modal —
    // scope everything to the modal panel to avoid ambiguity.
    const panel = await screen.findByText("Questions worth asking, from the first one a child asks to the ones scholars still argue over.");
    const { getByText } = within(panel.closest(".room"));
    expect(getByText("Prompt Library")).toBeInTheDocument();

    await user.click(getByText(/who is hanuman/i));

    expect(document.querySelector(".promptPanel")).not.toBeInTheDocument();
    expect(api.chat).toHaveBeenCalledWith(expect.stringContaining("Hanuman"), expect.objectContaining({ conversation_id: expect.any(String) }), expect.any(Function));
    expect(await screen.findByText(/hanuman's devotion teaches selfless service/i)).toBeInTheDocument();
  });
});
