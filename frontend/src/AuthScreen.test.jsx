import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import AuthScreen from "./AuthScreen";
import api from "./api";

vi.mock("./api", async (original) => (await import("./testApi")).mockApi(original));

describe("AuthScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the login form by default", () => {
    render(<AuthScreen onAuthed={vi.fn()} />);
    expect(screen.getByTestId("authSubmit")).toHaveTextContent(/^log in$/i);
    expect(screen.queryByPlaceholderText(/full name/i)).not.toBeInTheDocument();
  });

  it("switches to signup mode and shows the name field", async () => {
    const user = userEvent.setup();
    render(<AuthScreen onAuthed={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^sign up$/i }));
    expect(screen.getByPlaceholderText(/full name/i)).toBeInTheDocument();
  });

  it("shows a validation error for an invalid email", async () => {
    const user = userEvent.setup();
    render(<AuthScreen onAuthed={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(/^email$/i), "not-an-email");
    await user.type(screen.getByPlaceholderText(/^password$/i), "supersecret");
    fireEvent.submit(screen.getByPlaceholderText(/^password$/i).closest("form"));

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(api.login).not.toHaveBeenCalled();
  });

  it("shows a validation error for a short password", async () => {
    const user = userEvent.setup();
    render(<AuthScreen onAuthed={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(/^email$/i), "user@example.com");
    await user.type(screen.getByPlaceholderText(/^password$/i), "short");
    fireEvent.submit(screen.getByPlaceholderText(/^password$/i).closest("form"));

    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(api.login).not.toHaveBeenCalled();
  });

  it("submits valid login credentials and calls onAuthed", async () => {
    const onAuthed = vi.fn();
    api.login.mockResolvedValueOnce({ data: { user: { id: 1, name: "Test User", email: "user@example.com" } } });

    const user = userEvent.setup();
    render(<AuthScreen onAuthed={onAuthed} />);

    await user.type(screen.getByPlaceholderText(/^email$/i), "user@example.com");
    await user.type(screen.getByPlaceholderText(/^password$/i), "supersecret");
    fireEvent.submit(screen.getByPlaceholderText(/^password$/i).closest("form"));

    await waitFor(() => expect(api.login).toHaveBeenCalledWith("user@example.com", "supersecret", true));
    await waitFor(() => expect(onAuthed).toHaveBeenCalledWith({ id: 1, name: "Test User", email: "user@example.com" }));
  });

  it("shows the server error message when login fails", async () => {
    api.login.mockRejectedValueOnce({ response: { data: { error: "Invalid email or password" } } });

    const user = userEvent.setup();
    render(<AuthScreen onAuthed={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(/^email$/i), "user@example.com");
    await user.type(screen.getByPlaceholderText(/^password$/i), "supersecret");
    fireEvent.submit(screen.getByPlaceholderText(/^password$/i).closest("form"));

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();
  });

  it("shows only the providers that are set up, and tells them whether to remember", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AuthScreen onAuthed={vi.fn()} />);
    expect(screen.queryByRole("link", { name: /continue with/i })).not.toBeInTheDocument();

    rerender(<AuthScreen onAuthed={vi.fn()} providers={{ google: true }} />);
    const google = screen.getByRole("link", { name: /continue with google/i });
    expect(google).toHaveAttribute("href", "/api/auth/google?remember=1");
    expect(screen.queryByRole("link", { name: /continue with facebook/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /remember me/i }));
    expect(google).toHaveAttribute("href", "/api/auth/google");
  });

  it("shows and hides the password", async () => {
    render(<AuthScreen onAuthed={vi.fn()} />);
    const box = screen.getByPlaceholderText(/^password$/i);
    fireEvent.click(screen.getByRole("button", { name: "Show the password" }));
    expect(box).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "Hide the password" }));
    expect(box).toHaveAttribute("type", "password");
  });

  it("sets a new password from a one-time link", async () => {
    const onAuthed = vi.fn();
    api.resetPassword.mockResolvedValueOnce({ data: { user: { id: 1 } } });
    render(<AuthScreen onAuthed={onAuthed} gateReason="reset" resetToken="tok" />);
    const box = screen.getByPlaceholderText("New password");
    fireEvent.change(box, { target: { value: "a-new-one-9" } });
    fireEvent.submit(box.closest("form"));
    await waitFor(() => expect(onAuthed).toHaveBeenCalledWith({ id: 1 }));
    expect(api.resetPassword).toHaveBeenCalledWith("tok", "a-new-one-9");
  });
});
