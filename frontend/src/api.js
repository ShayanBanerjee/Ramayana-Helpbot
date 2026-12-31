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
  site: () => client.get("/site"),

  me: () => client.get("/auth/me"),
  signup: (name, email, password, remember) => client.post("/auth/signup", { name, email, password, remember }),
  login: (email, password, remember) => client.post("/auth/login", { email, password, remember }),
  logout: () => client.post("/auth/logout"),
  resetPassword: (token, password) => client.post("/auth/reset", { token, password }),
  updateMe: (changes) => client.patch("/auth/me", changes),
  changePassword: (current, password) => client.post("/auth/password", { current, password }),
  logoutEverywhere: () => client.post("/auth/logout-everywhere"),
  activity: () => client.get("/auth/activity"),
  disconnect: (provider) => client.delete(`/auth/identities/${provider}`),
  deleteMe: (proof) => client.delete("/auth/me", { data: proof }),
  exportUrl: "/api/auth/export",

  plans: () => client.get("/billing"),
  checkout: (price, code) => client.post("/billing/checkout", { price, ...(code && { code }) }),
  useCode: (code) => client.post("/billing/code", { code }),
  cancelPlan: () => client.post("/billing/cancel"),

  conversations: () => client.get("/chat/conversations"),
  history: (conversation) => client.get("/chat/history", { params: { conversation } }),
  // options: { conversation_id }, plus one of { agent }, { persona }, { mode: "council" | "sabha" }, or none for automatic
  chat,
  feedback: (messageId, rating, comment) => client.post("/chat/feedback", { message_id: messageId, rating, comment }),
  saveAnswer: (messageId, saved) => client.post("/chat/save", { message_id: messageId, saved }),
  saved: () => client.get("/chat/saved"),
  search: (q) => client.get("/chat/search", { params: { q } }),
  clearChat: (conversation) => client.post("/chat/clear", { conversation_id: conversation }),
  ingest: (files) => {
    const form = new FormData();
    for (const f of files) form.append("files", f);
    return client.post("/ingest", form, { headers: { "Content-Type": "multipart/form-data" } });
  },

  // A full page visit, not a request: signing in with a provider needs a real redirect.
  providerUrl: (provider, { remember, link } = {}) =>
    `/api/auth/${provider}${link ? "?link=1" : remember ? "?remember=1" : ""}`,

  adminStats: (days) => client.get("/admin/stats", { params: { days } }),
  adminSessions: (params) => client.get("/admin/sessions", { params }),
  adminSession: (id) => client.get(`/admin/sessions/${id}`),
  adminExportUrl: (days) => `/api/admin/export.csv?days=${days}`,
  adminLive: () => client.get("/admin/live"),
  adminWorkflow: (days) => client.get("/admin/workflow", { params: { days } }),
  adminFinance: (days) => client.get("/admin/finance", { params: { days } }),
  adminPeople: (params) => client.get("/admin/people", { params }),
  adminChangePerson: (id, change) => client.post(`/admin/people/${id}`, change),
  adminDeletePerson: (id, email) => client.delete(`/admin/people/${id}`, { data: { email } }),
  adminPerson: (id) => client.get(`/admin/people/${id}`),
  adminChangePeople: (change) => client.post("/admin/people/bulk", change),
  adminAudience: (days) => client.get("/admin/audience", { params: { days } }),
  adminGuests: (params) => client.get("/admin/guests", { params }),
  adminGuest: (key) => client.get(`/admin/guests/${key}`),
  adminDeleteGuest: (key) => client.delete(`/admin/guests/${key}`, { data: { confirm: true } }),
  adminRestrictions: () => client.get("/admin/restrictions"),
  adminRestrict: (rule) => client.post("/admin/restrictions", rule),
  adminLift: (id) => client.delete(`/admin/restrictions/${id}`),
  adminDiscounts: () => client.get("/admin/discounts"),
  adminDiscountOutlook: (percent) => client.get("/admin/discounts/outlook", { params: { percent } }),
  adminAddDiscount: (discount) => client.post("/admin/discounts", discount),
  adminSwitchDiscount: (id, off) => client.post(`/admin/discounts/${id}`, { off }),
  adminSettings: () => client.get("/admin/settings"),
  adminSaveSettings: (changes) => client.post("/admin/settings", changes),
  adminAdmins: () => client.get("/admin/admins"),
  adminSetAdmin: (email, powers) => client.post("/admin/admins", { email, powers }),
  adminDatabase: () => client.get("/admin/database"),
  adminDatabaseTask: (task) => client.post("/admin/database", { task }),
  adminTable: (name, page) => client.get(`/admin/database/${name}`, { params: { page } }),
  adminBackupUrl: (name) => `/api/admin/backups/${name}`,
  adminConnections: () => client.get("/admin/connections"),
  adminEvents: (page) => client.get("/admin/events", { params: { page } }),
};

export default api;
