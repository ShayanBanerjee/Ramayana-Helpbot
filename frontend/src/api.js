import axios from "axios";

const client = axios.create({
  baseURL: "/api",
  withCredentials: true, // send/receive the Flask session cookie
});

// Same shape as an axios failure, so callers handle both alike.
const failure = (status, data) => Object.assign(new Error(data?.error || "Request failed"), { response: { status, data } });

/**
 * Asks a question and reports progress as it happens. The server answers in newline-delimited JSON:
 * { type: "stage" | "agent" | "token", ... } while working, then "done" with the whole answer, or "error".
 */
async function chat(question, options = {}, onEvent = () => {}) {
  const res = await fetch("/api/chat", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, stream: true, ...options }),
  });
  if (!res.ok) throw failure(res.status, await res.json().catch(() => null));

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? "\n" : decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === "done") return { data: event };
      if (event.type === "error") throw failure(event.status, event);
      onEvent(event);
    }
    if (done) throw failure(0, null); // the connection dropped before an answer came
  }
}

export const api = {
  me: () => client.get("/auth/me"),
  signup: (name, email, password) => client.post("/auth/signup", { name, email, password }),
  login: (email, password) => client.post("/auth/login", { email, password }),
  logout: () => client.post("/auth/logout"),

  conversations: () => client.get("/chat/conversations"),
  history: (conversation) => client.get("/chat/history", { params: { conversation } }),
  // options: { conversation_id }, plus one of { agent }, { persona }, { mode: "council" | "sabha" }, or none for automatic
  chat,
  feedback: (messageId, rating, comment) => client.post("/chat/feedback", { message_id: messageId, rating, comment }),
  clearChat: (conversation) => client.post("/chat/clear", { conversation_id: conversation }),
  ingest: (files) => {
    const form = new FormData();
    for (const f of files) form.append("files", f);
    return client.post("/ingest", form, { headers: { "Content-Type": "multipart/form-data" } });
  },

  googleLoginUrl: "/api/auth/google",
  facebookLoginUrl: "/api/auth/facebook",

  adminStats: (days) => client.get("/admin/stats", { params: { days } }),
  adminSessions: (params) => client.get("/admin/sessions", { params }),
  adminSession: (id) => client.get(`/admin/sessions/${id}`),
  adminExportUrl: (days) => `/api/admin/export.csv?days=${days}`,
  getAdLevel: () => client.get("/admin/ad-level"),
  setAdLevel: (level) => client.post("/admin/ad-level", { level }),
};

export default api;
