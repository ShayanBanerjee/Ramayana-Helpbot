import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";
import api from "./api";

vi.mock("./api", () => ({
  default: {
    me: vi.fn(),
    history: vi.fn(),
    conversations: vi.fn(),
    chat: vi.fn(),
    clearChat: vi.fn(),
    ingest: vi.fn(),
    logout: vi.fn(),
    login: vi.fn(),
    signup: vi.fn(),
    googleLoginUrl: "/api/auth/google",
    facebookLoginUrl: "/api/auth/facebook",
    adminStats: vi.fn(),
    getAdLevel: vi.fn().mockResolvedValue({ data: { level: 0 } }),
    setAdLevel: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("Guest flow", () => {
  it("shows the remaining-questions counter and decrements it after a guest message", async () => {
    api.me.mockResolvedValueOnce({ data: { user: null } });
    api.conversations.mockResolvedValueOnce({
      data: { conversations: [], guest: { remaining: 10, limit: 10 } },
    });
    api.chat.mockResolvedValueOnce({
      data: {
        answer: "Hanuman is Rama's devoted companion.",
        sources: [],
        guest: { remaining: 9, limit: 10 },
      },
    });

    const user = userEvent.setup();
    render(<App />);

    const chip = await screen.findByText(/who is hanuman/i);
    await user.click(chip.closest("button"));

    expect(await screen.findByText(/hanuman is rama's devoted companion/i)).toBeInTheDocument();
    expect(await screen.findByTestId("guestCounterTopbar")).toHaveTextContent("9/10 free");
  });

  it("gates into the auth screen once the guest exhausts all 10 questions, without losing the transcript", async () => {
    api.me.mockResolvedValueOnce({ data: { user: null } });
    api.conversations.mockResolvedValueOnce({
      data: {
        conversations: [],
        guest: { remaining: 0, limit: 10 },
      },
    });
    api.chat.mockResolvedValueOnce({ data: { answer: "Earlier answer.", sources: [], guest: { remaining: 0, limit: 10 } } });
    api.chat.mockRejectedValueOnce({
      response: {
        status: 403,
        data: {
          error: "guest_limit_reached",
          message: "You've used all 10 free questions as a guest.",
          guest: { remaining: 0, limit: 10 },
        },
      },
    });

    const user = userEvent.setup();
    render(<App />);

    fireEvent.click((await screen.findByText(/who is hanuman/i)).closest("button"));
    await screen.findByText("Earlier answer.");

    const input = screen.getByPlaceholderText(/ask about rama/i);
    await user.type(input, "One more question");
    const sendBtn = screen.getByTitle("Send");
    await user.click(sendBtn);

    expect(await screen.findByText(/used all 10 free questions/i)).toBeInTheDocument();
    // The gate is the full-screen AuthScreen — a real sign-in path, not a dead end.
    expect(screen.getByTestId("authSubmit")).toBeInTheDocument();
  });

  it("lets a guest voluntarily sign in before hitting the limit, and cancel back to guest chat", async () => {
    api.me.mockResolvedValueOnce({ data: { user: null } });
    api.conversations.mockResolvedValueOnce({
      data: { conversations: [], guest: { remaining: 7, limit: 10 } },
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByText(/log in \/ sign up/i));
    expect(await screen.findByTestId("authSubmit")).toBeInTheDocument();

    await user.click(screen.getByText(/continue as guest/i));
    expect(await screen.findByTestId("landingGreeting")).toBeInTheDocument();
  });

  it("keeps the conversation on screen when a guest signs in", async () => {
    api.me.mockResolvedValueOnce({ data: { user: null } });
    api.conversations.mockResolvedValue({ data: { conversations: [], guest: null } });
    api.chat.mockResolvedValueOnce({ data: { answer: "First answer.", sources: [], guest: { remaining: 0, limit: 10 } } });
    api.chat.mockRejectedValueOnce({
      response: { status: 403, data: { error: "guest_limit_reached", guest: { remaining: 0, limit: 10 } } },
    });
    render(<App />);

    fireEvent.click((await screen.findByText(/who is hanuman/i)).closest("button"));
    await screen.findByText("First answer.");
    fireEvent.change(screen.getByPlaceholderText(/ask about rama/i), { target: { value: "One more" } });
    fireEvent.click(screen.getByTitle("Send"));
    await screen.findByTestId("authSubmit");

    api.login.mockResolvedValueOnce({
      data: { user: { id: 1, name: "Sita Devi", email: "sita@example.com" } },
    });
    fireEvent.click(screen.getByText(/log in instead/i));
    fireEvent.change(screen.getByPlaceholderText(/^email$/i), { target: { value: "sita@example.com" } });
    fireEvent.change(screen.getByPlaceholderText(/^password$/i), { target: { value: "supersecret1" } });
    fireEvent.submit(screen.getByPlaceholderText(/^password$/i).closest("form"));

    expect((await screen.findAllByText("Sita Devi")).length).toBeGreaterThan(0);
    expect(screen.getByText("First answer.")).toBeInTheDocument();
    // The question the limit stopped is handed back, ready to send.
    expect(screen.getByPlaceholderText(/ask about rama/i)).toHaveValue("One more");
  });
});
