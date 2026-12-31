import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  Upload,
  Bookmark,
  Search,
  Settings as SettingsIcon,
  Telescope,
  Paperclip,
  Send,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ScrollText,
  HandCoins,
  Users,
  Sun,
  Moon,
  Menu,
  X,
  User as UserIcon,
  LogOut,
  BookMarked,
  Sparkles,
  Mail,
  Map as MapIcon,
  MapPin,
  Headphones,
  LayoutDashboard,
  Landmark,
  LibraryBig,
  Eye,
  Feather,
  ChevronDown,
  Drama,
  Atom,
  SquarePen,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import api from "./api";
import AuthScreen from "./AuthScreen";
import AdSlot from "./AdSlot";
import Landing from "./Landing";
import Logo, { Brand } from "./Logo";
import AgentIcon from "./AgentIcon";
import Prose from "./Prose";
import Feedback from "./Feedback";
import LiveAnswer from "./LiveAnswer";
import { live } from "./live";
import { voiceById } from "./voices";
import { splitFollowUps } from "./answerText";
import { Embers } from "./DivineAmbience";
import { agentById } from "./agentsData";
import { personaById } from "./personasData";
import AnswerActions from "./AnswerActions";
import { AUTH_ERRORS } from "./ProviderMarks";

// Each room is its own download, fetched when the page has gone quiet, so the first screen stays light.
const ROOMS = {
  AtmaVichara: () => import("./AtmaVichara"),
  AuraCleaning: () => import("./AuraCleaning"),
  AyodhyaSpecial: () => import("./AyodhyaSpecial"),
  ContactPanel: () => import("./ContactPanel"),
  Discover: () => import("./Discover"),
  Drishti: () => import("./Drishti"),
  Granthalaya: () => import("./Granthalaya"),
  Legends: () => import("./Legends"),
  Manana: () => import("./Manana"),
  Manuscript: () => import("./Manuscript"),
  Palette: () => import("./Palette"),
  Plans: () => import("./Plans"),
  PromptLibrary: () => import("./PromptLibrary"),
  Sabha: () => import("./Sabha"),
  SacredMap: () => import("./SacredMap"),
  Saved: () => import("./Saved"),
  Settings: () => import("./Settings"),
  ShlokaLibrary: () => import("./ShlokaLibrary"),
  Vijnana: () => import("./Vijnana"),
};
const [
  AtmaVichara, AuraCleaning, AyodhyaSpecial, ContactPanel, Discover, Drishti, Granthalaya, Legends, Manana, Manuscript,
  Palette, Plans, PromptLibrary, Sabha, SacredMap, Saved, Settings, ShlokaLibrary, Vijnana,
] = Object.values(ROOMS).map((load) => lazy(load));
const Dashboard = lazy(() => import("./Dashboard")); // readers never need to download it

const THEME_KEY = "ramayana_helpbot_theme";
const VEIL_KEY = "ramayana_helpbot_veil";
const MANUSCRIPT_KEY = "ramayana_helpbot_manuscript";
const TEXT_KEY = "ramayana_helpbot_text";
const CALM_KEY = "ramayana_helpbot_calm";

// Until the server has spoken, and if it never does.
const SITE = { ad_level: 0, announcement: "", featured: [], paused: false, signups_open: true, guest_limit: 5, member_daily: 20, choices: [], providers: {} };

/** What the address says on arrival: a note from Google or Facebook, or a link to choose a new password. Read once, then
 *  taken out of the address bar, so that it isn't shared or replayed. */
function arrival() {
  const query = new URLSearchParams(window.location.search);
  const token = window.location.hash.startsWith("#reset=") ? window.location.hash.slice(7) : null;
  const error = query.get("auth_error");
  const came = { error: error && (AUTH_ERRORS[error] || AUTH_ERRORS.failed), welcome: query.has("welcome"), token };
  if (error || came.welcome || token) window.history.replaceState(null, "", window.location.pathname);
  return came;
}

// Browsers only offer randomUUID on https and localhost.
const newConversationId = () =>
  globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

function nowTs(iso) {
  // The server stores UTC and sends it without a zone, which JavaScript would read as local time.
  const d = iso ? new Date(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "Z") : new Date();
  return d.toLocaleString();
}

function relevanceTier(score) {
  if (typeof score !== "number") return "mid";
  if (score >= 0.55) return "high";
  if (score >= 0.3) return "mid";
  return "low";
}

// Friendly display names for known indexed texts — falls back to a cleaned
// up version of the raw filename for anything not in this list (uploaded
// PDFs, future additions), so a technical .pdf filename never has to be
// the primary thing the user reads in a citation.
const SOURCE_DISPLAY_NAMES = {
  "valmiki_ramayana_griffith.pdf": "Valmiki Ramayana (Griffith)",
  "bhagavad_gita_telang.pdf": "Bhagavad Gita (Telang)",
  "vishnu_purana_dutt.pdf": "Vishnu Purana (Dutt)",
  "ramcharitmanas_growse.pdf": "Ramcharitmanas (Growse)",
  "markandeya_purana_dutt.pdf": "Markandeya Purana (Dutt)",
  "upanishads_max_muller_vol1.pdf": "The Upanishads, Vol. 1 (Müller)",
  "devi_bhagavata_purana.pdf": "Devi Bhagavata Purana (Vijnanananda)",
  "garuda_puranam_dutt.pdf": "Garuda Purana (Dutt)",
  "agni_puranam_dutt.pdf": "Agni Purana (Dutt)",
  "srimad_bhagavatam_dutt.pdf": "Srimad Bhagavatam (Dutt)",
  "ramayana_uttara_kandam_dutt.pdf": "Valmiki Ramayana, Uttara Kanda (Dutt)",
  "adhyatma_ramayana_baijnath.pdf": "Adhyatma Ramayana (Baij Nath)",
  "uttara_rama_charita_belvalkar.pdf": "Bhavabhuti's Uttara Rama Charita (Belvalkar)",
  "bhagavata_purana_study_sinha.pdf": "A Study of the Bhagavata Purana (Sinha)",
  "upanishads_max_muller_vol2.pdf": "The Upanishads, Vol. 2 (Müller)",
  "vedanta_sutras_shankara_thibaut_part1.pdf": "Vedanta Sutras with Shankara, Part 1 (Thibaut)",
  "vedanta_sutras_shankara_thibaut_part2.pdf": "Vedanta Sutras with Shankara, Part 2 (Thibaut)",
  "vivekachudamani_madhavananda.pdf": "Vivekachudamani (Madhavananda)",
  "mandukya_gaudapada_dvivedi.pdf": "Mandukya Upanishad with Gaudapada (Dvivedi)",
  "laghu_yoga_vasishtha_aiyer.pdf": "Laghu Yoga Vasishtha (Aiyer)",
  "jnana_yoga_vivekananda.pdf": "Jnana Yoga (Vivekananda)",
  "atma_bodha_taylor.pdf": "Prabodha Chandrodaya & Atma Bodha (Taylor)",
  "padma_purana.pdf": "Padma Purana",
  "shiva_purana_shastri_part1.pdf": "Shiva Purana, Part 1 (Shastri)",
  "rigveda_griffith_vol1.pdf": "Rig Veda, Vol. 1 (Griffith)",
  "rigveda_griffith_vol2.pdf": "Rig Veda, Vol. 2 (Griffith)",
};

function displaySourceName(fileName) {
  if (!fileName) return "unknown";
  if (SOURCE_DISPLAY_NAMES[fileName]) return SOURCE_DISPLAY_NAMES[fileName];
  return fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
}

/**
 * Reveals an answer that arrived all at once (small talk, a redirect, or a server that doesn't
 * stream) a few words at a time. Streamed answers and loaded history pass animate=false. The
 * effect must stay idempotent (schedule fresh, always clear on cleanup) rather than guard itself
 * with a "did this already start" ref: StrictMode's mount, cleanup, mount replay would clear the
 * first interval and the guard would stop a second, leaving the text at zero characters.
 */
function AnimatedMarkdown({ text, animate }) {
  const [visibleChars, setVisibleChars] = useState(animate ? 0 : text.length);
  const [done, setDone] = useState(!animate);

  useEffect(() => {
    if (!animate) return;
    setVisibleChars(0);
    setDone(false);
    // Reveal a few words per tick rather than one, so long answers don't
    // drag the "generating" feel out well past when a reader has already
    // caught up to the visible text.
    const WORDS_PER_TICK = 3;
    const tokens = text.split(/(\s+)/);
    let i = 0;
    let charCount = 0;
    const interval = setInterval(() => {
      if (i >= tokens.length) {
        clearInterval(interval);
        setDone(true);
        return;
      }
      for (let n = 0; n < WORDS_PER_TICK && i < tokens.length; n++) {
        charCount += tokens[i].length;
        i++;
      }
      setVisibleChars(charCount);
    }, 28);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, animate]);

  const skip = () => {
    if (!animate || done) return;
    setVisibleChars(text.length);
    setDone(true);
  };

  return (
    <div onClick={skip} title={animate && !done ? "Click to show the full answer" : undefined}>
      <Prose>{animate && !done ? text.slice(0, visibleChars) : text}</Prose>
    </div>
  );
}

function initials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || name[0].toUpperCase();
}

/** The voices behind a council or Sabha answer, one at a time. */
function CouncilViews({ views }) {
  const [active, setActive] = useState(0);
  return (
    <div className="council">
      <div className="councilTabs">
        {views.map((v, i) => (
          <button
            key={v.agent}
            type="button"
            className={"councilTab" + (i === active ? " active" : "")}
            aria-pressed={i === active}
            onClick={() => setActive(i)}
          >
            <AgentIcon id={v.agent} size={15} />
            {voiceById(v.agent)?.name || v.agent}
          </button>
        ))}
      </div>
      <div className="councilView" key={active}>
        <p className="councilRole">{voiceById(views[active].agent)?.role}</p>
        <Prose>{views[active].view}</Prose>
      </div>
    </div>
  );
}

/** Whether the lines quoted in an answer were found, word for word, in the passages it was written from. */
function QuoteCheck({ quotes }) {
  if (!quotes?.checked) return null;
  const missing = quotes.missing || [];
  if (!missing.length) {
    return (
      <p className="quoteCheck ok">
        <ShieldCheck size={14} />
        {quotes.checked === 1 ? "The quotation was" : `All ${quotes.checked} quotations were`} found in the source passages
      </p>
    );
  }
  return (
    <details className="quoteCheck warn">
      <summary>
        <ShieldAlert size={14} />
        {missing.length} of {quotes.checked} {quotes.checked === 1 ? "quotation" : "quotations"} not found word for word
      </summary>
      <p>Treat this wording as a paraphrase, and check the cited pages:</p>
      <ul>{missing.map((q) => <li key={q}>{q}</li>)}</ul>
    </details>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined=loading, null=anonymous/guest, object=authed
  const [chat, setChat] = useState([]);
  const [guestInfo, setGuestInfo] = useState(null); // {remaining, limit} while anonymous, else null
  const [came] = useState(arrival);
  const [authGate, setAuthGate] = useState(came.token ? "reset" : null); // null | "forced" | "voluntary" | "login" | "reset"
  const [site, setSite] = useState(SITE);
  const [usage, setUsage] = useState(null); // credits, for those with an account
  const [model, setModel] = useState(null); // null = the site's own | "quick" | "thoughtful" | "deep"
  const [room, setRoom] = useState(null); // null | { settings?: tab } | { plans } | { saved } | { discover?: tab } | { universe: id } | { quiet: true or id }
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false); // the announcement, for this visit
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(came.error ? { type: "bad", text: came.error } : null); // {type: "ok"|"bad", text: string}
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [shlokasOpen, setShlokasOpen] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(null); // null | { place?: id }
  const [legends, setLegends] = useState(null); // null | { id?: legend id }
  const [ayodhyaOpen, setAyodhyaOpen] = useState(false);
  const [auraOpen, setAuraOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [guide, setGuide] = useState(null); // null = automatic | an agent or persona id | "council" | "sabha"
  const [recent, setRecent] = useState([]); // [{ id, title, ts }], newest first
  const [sabhaOpen, setSabhaOpen] = useState(false);
  const [atmaOpen, setAtmaOpen] = useState(false);
  const [library, setLibrary] = useState(null); // null | { entry?: id, section?: id }
  const [leaves, setLeaves] = useState(null); // null | { sources, startAt }
  const [voices, setVoices] = useState(null); // null | { persona?: id }
  const [scienceOpen, setScienceOpen] = useState(null); // null | { entry?: id }
  const [manuscript, setManuscript] = useState(() => localStorage.getItem(MANUSCRIPT_KEY) === "on");
  const [textSize, setTextSize] = useState(() => localStorage.getItem(TEXT_KEY) || "normal");
  const [calm, setCalm] = useState(() => localStorage.getItem(CALM_KEY) === "on");
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "system");
  const [veilOpacity, setVeilOpacity] = useState(() => {
    const stored = parseFloat(localStorage.getItem(VEIL_KEY));
    return Number.isFinite(stored) ? stored : 0.55;
  });
  // Lives only in memory, so a reload starts a clean page. Older conversations are under "Recent".
  const conversationRef = useRef(null);
  conversationRef.current ??= newConversationId();
  const chatRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    api
      .me()
      .then((res) => {
        setUser(res.data.user);
        setUsage(res.data.usage || null);
        if (came.welcome && res.data.user) setStatus({ type: "ok", text: `Welcome, ${res.data.user.name.split(" ")[0]}` });
      })
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    if (!window.requestIdleCallback || navigator.connection?.saveData) return undefined;
    const idle = requestIdleCallback(() => Object.values(ROOMS).forEach((load) => load().catch(() => {})), { timeout: 8000 });
    return () => cancelIdleCallback(idle);
  }, []);

  useEffect(() => {
    // Again after signing in or out: Pro readers see no advertisements.
    api
      .site()
      .then((res) => setSite({ ...SITE, ...res.data }))
      .catch(() => {});
  }, [user?.id, user?.plan, adminOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      setPaletteOpen((open) => !open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    // The look a reader chose follows their account to a new device.
    const { theme: t, text_size: size, calm: still } = user?.prefs || {};
    if (t) setTheme(t);
    if (size) setTextSize(size);
    if (still !== undefined) setCalm(still);
  }, [user?.id]);

  useEffect(() => {
    if (user === undefined) return; // still resolving /auth/me
    refreshRecent();
  }, [user]);

  useEffect(() => {
    // Show a new question at once, but don't pull a reader away when its answer lands.
    // The empty landing page opens at its top.
    if (!chatRef.current) return;
    if (!chat.length) chatRef.current.scrollTop = 0;
    else if (chat[chat.length - 1].role === "user" || chat[0].loaded) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat]);

  useEffect(() => {
    // The sign-in screen replaces the transcript; don't replay the last answer on the way back.
    if (authGate) setChat((prev) => prev.map((m) => ({ ...m, animate: false })));
  }, [authGate]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", theme);
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(VEIL_KEY, String(veilOpacity));
  }, [veilOpacity]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-manuscript", manuscript);
    localStorage.setItem(MANUSCRIPT_KEY, manuscript ? "on" : "off");
  }, [manuscript]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-large", textSize === "large");
    localStorage.setItem(TEXT_KEY, textSize);
  }, [textSize]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-calm", calm);
    localStorage.setItem(CALM_KEY, calm ? "on" : "off");
  }, [calm]);

  const changeLook = (change) => {
    if ("theme" in change) setTheme(change.theme);
    if ("textSize" in change) setTextSize(change.textSize);
    if ("calm" in change) setCalm(change.calm);
    if ("manuscript" in change) setManuscript(change.manuscript);
    if ("veil" in change) setVeilOpacity(change.veil);
    const prefs = {
      ...(change.theme && { theme: change.theme }),
      ...(change.textSize && { text_size: change.textSize }),
      ...("calm" in change && { calm: change.calm }),
    };
    if (user && Object.keys(prefs).length) api.updateMe({ prefs }).catch(() => {}); // it is already right on this device
  };

  const toggleTheme = () => {
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const effectiveCurrent = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    changeLook({ theme: effectiveCurrent === "dark" ? "light" : "dark" });
  };

  const isDark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);

  const addMsg = (role, content, sources = null, opts = {}) => {
    setChat((prev) => [
      ...prev,
      { id: opts.id, role, content, sources, meta: opts.meta, ts: new Date().toISOString(), animate: !!opts.animate },
    ]);
  };

  const refreshRecent = () =>
    api
      .conversations()
      .then((res) => {
        setRecent(res.data.conversations || []);
        setGuestInfo(res.data.guest || null);
        setUsage(res.data.usage || null);
      })
      .catch(() => {});

  const newConversation = () => {
    conversationRef.current = newConversationId();
    setChat([]);
    setStatus(null);
    setSidebarOpen(false);
    setGuide((g) => (personaById(g) ? null : g));
  };

  const openConversation = async (id) => {
    setStatus(null);
    try {
      const res = await api.history(id);
      conversationRef.current = id;
      setChat((res.data.messages || []).map((m) => ({ ...m, loaded: true })));
      setSidebarOpen(false);
    } catch {
      setStatus({ type: "bad", text: "Could not open that conversation. Try again." });
    }
  };

  const clearChat = async () => {
    setStatus(null);
    try {
      await api.clearChat(conversationRef.current);
      newConversation();
      refreshRecent();
    } catch {
      setStatus({ type: "bad", text: "Could not delete this conversation. Try again." });
    }
  };

  const signedOut = () => {
    setUser(null);
    setUsage(null);
    setModel(null);
    setRoom(null);
    setRecent([]);
    newConversation();
  };

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      signedOut();
    }
  };

  const handleAuthed = (authedUser) => {
    setAuthGate(null);
    // The transcript stays on screen: the backend has moved it to the account, under the same id.
    setUser(authedUser);
  };

  // `opts` says who should answer: { agent }, { persona }, { council: true } or { mode }. Without it
  // a typed question goes to whoever is picked under the box. A question from a card does too,
  // unless that is a character: a general question shouldn't be answered as Ravana.
  // `suggested` marks wording that is ours, not the reader's: only those answers are kept to be reused.
  const send = async (q, opts = {}) => {
    const text = (q ?? question).trim();
    if (!text || busy) return;
    const picked = q !== undefined && personaById(guide) ? null : guide;
    const chosen = opts.council ? "council" : opts.mode || opts.persona || opts.agent || picked;
    const who =
      chosen === "council" || chosen === "sabha"
        ? { mode: chosen }
        : personaById(chosen)
          ? { persona: chosen }
          : chosen
            ? { agent: chosen }
            : {};
    if (who.persona) setGuide(chosen); // stay in conversation with them

    setStatus(null);
    setBusy(true);
    live.reset();
    addMsg("user", text);
    setQuestion("");

    try {
      const res = await api.chat(text, { conversation_id: conversationRef.current, ...who, ...(model && { model }), ...(opts.suggested && { suggested: true }) }, live.push);
      addMsg("assistant", res.data.answer, res.data.sources || [], { animate: !live.get().text, meta: res.data.meta, id: res.data.message_id });
      if (res.data.guest) setGuestInfo(res.data.guest);
      if (res.data.usage) setUsage(res.data.usage);
      refreshRecent();
    } catch (e) {
      const data = e?.response?.data;
      if (e?.response?.status === 403 && data?.error === "guest_limit_reached") {
        setChat((prev) => prev.slice(0, -1)); // drop the optimistic question — the backend never saved it
        setGuestInfo(data.guest || { remaining: 0, limit: 5 });
        setAuthGate("forced");
        setQuestion(text); // hand the unanswered question back so it isn't lost
        return;
      }
      if (["limit_reached", "paused", "busy"].includes(data?.error)) {
        setChat((prev) => prev.slice(0, -1)); // the question was never taken, so hand it back
        setQuestion(text);
        setStatus({ type: "bad", text: data.message });
        if (data.error === "limit_reached") {
          setUsage(data.usage);
          setRoom({ plans: true });
        }
        return;
      }
      addMsg("assistant", data?.message || data?.error || "The connection dropped before the answer arrived. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const uploadPdfs = async (files) => {
    if (!files || files.length === 0) return;

    setStatus(null);
    setBusy(true);
    setSidebarOpen(false);

    try {
      const res = await api.ingest(files);
      setStatus({
        type: "ok",
        text: `Indexed ${res.data.chunks_indexed} chunks from uploaded PDFs.`,
      });
      addMsg(
        "assistant",
        `Indexing complete.\n\nYou can now ask questions about the uploaded PDFs. Try: **"Summarize Balakanda"** or **"Who is Hanuman?"**`
      );
    } catch (e) {
      setStatus({ type: "bad", text: "Ingestion failed. Check backend logs and PDF quality." });
    } finally {
      setBusy(false);
    }
  };

  if (user === undefined) {
    return (
      <>
        <div className="bgArt" />
        <div className="bgVeil" style={{ opacity: veilOpacity }} />
        <div className="loadingSplash">
          <Logo size={88} />
        </div>
      </>
    );
  }

  if (authGate) {
    return (
      <AuthScreen
        onAuthed={handleAuthed}
        gateReason={authGate}
        onCancel={authGate === "forced" ? undefined : () => setAuthGate(null)}
        guestLimit={guestInfo?.limit ?? site.guest_limit}
        memberDaily={site.member_daily}
        providers={site.providers}
        signupsOpen={site.signups_open}
        resetToken={authGate === "reset" ? came.token : null}
      />
    );
  }

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="application/pdf"
      multiple
      style={{ display: "none" }}
      onChange={(e) => {
        uploadPdfs(e.target.files);
        e.target.value = "";
      }}
    />
  );

  const renderComposer = (variant) => (
    <div className={"composer" + (variant === "landing" ? " landing" : "")}>
      <div className="composerInner">
        {user?.is_admin && (
          <button
            className="attachBtn"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            title="Add PDFs to the shared library"
            type="button"
          >
            <Paperclip size={17} />
          </button>
        )}
        <input
          className="input"
          placeholder={busy ? "Working..." : "Ask about Rama, Sita, dharma, the Self..."}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
          }}
          disabled={busy}
        />
        <button className="sendBtn" onClick={() => send()} disabled={busy} title="Send" type="button">
          <Send size={17} />
        </button>
      </div>
      <div className="composerGuide">
        <button type="button" className="guidePill" onClick={() => setSabhaOpen(true)} disabled={busy}>
          <AgentIcon id={guide} size={14} />
          {guide === "council"
            ? "Council of three"
            : guide === "sabha"
              ? "Full Sabha"
              : personaById(guide)
                ? guide === "ishvara"
                  ? "Hearing the divine voice"
                  : `Speaking with ${personaById(guide).name}`
                : guide
                  ? `${agentById(guide).name}, ${agentById(guide).role.toLowerCase()}`
                  : "Guide: automatic"}
          <ChevronDown size={13} />
        </button>
        {guide && (
          <button type="button" className="guideClear" onClick={() => setGuide(null)} disabled={busy} title="Back to automatic">
            <X size={14} />
          </button>
        )}
        {(user?.plan === "pro" || user?.is_admin) && site.choices.length > 0 && (
          <select className="guidePill" value={model || ""} onChange={(e) => setModel(e.target.value || null)} disabled={busy} aria-label="Model">
            <option value="">Model: automatic</option>
            {site.choices.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.credits} {c.credits === 1 ? "credit" : "credits"}</option>)}
          </select>
        )}
      </div>
    </div>
  );

  const isLanding = chat.length === 0;
  const ask = (text, opts) => send(text, { ...opts, suggested: true });
  const openRoom = (to) => {
    if ("settings" in to || to.plans || to.saved || to.discover || to.universe || to.quiet) setRoom(to);
    else if (to.shlokas) setShlokasOpen(true);
    else if (to.prompts) setPromptsOpen(true);
    else if (to.sabha) setSabhaOpen(true);
    else if (to.ayodhya) setAyodhyaOpen(true);
    else if (to.contact) setContactOpen(true);
    else if (to.persona || to.voices) setVoices({ persona: to.persona });
    else if (to.science) setScienceOpen({ entry: to.science === true ? undefined : to.science });
    else if ("place" in to) setMapOpen({ place: to.place });
    else if ("legend" in to) setLegends({ id: to.legend });
    else if (to.atma) setAtmaOpen(true);
    else if (to.aura) setAuraOpen(true);
    else setLibrary({ entry: to.entry, section: to.section });
  };

  const signIn = () => setAuthGate("voluntary");
  const nearlyOut = usage && !usage.unlimited && usage.remaining <= Math.max(3, usage.limit * 0.1);
  const roomList = [
    { label: "Discover", open: { discover: "today" } },
    { label: "The universe", open: { discover: "universe" } },
    { label: "From the scholars", open: { discover: "scholars" } },
    { label: "Granthalaya, the library", open: {} },
    { label: "Sacred Geography, the map", open: { place: null } },
    { label: "Local legends", open: { legend: null } },
    { label: "Drishti, every side of the story", open: { voices: true } },
    { label: "Scripture and science", open: { science: true } },
    { label: "Sanskrit Shlokas", open: { shlokas: true } },
    { label: "Who am I?", open: { atma: true } },
    { label: "Questions to sit with", open: { quiet: true } },
    { label: "Daily Aura Cleaning", open: { aura: true } },
    { label: "Ayodhya Special", open: { ayodhya: true } },
    { label: "Sabha of guides", open: { sabha: true } },
    { label: "Prompt Library", open: { prompts: true } },
    { label: "Saved answers", open: { saved: true } },
    { label: "Plans", open: { plans: true } },
    { label: "Settings", open: { settings: undefined } },
    { label: "New conversation", run: newConversation },
    { label: isDark ? "Light mode" : "Dark mode", run: toggleTheme },
    ...(user?.is_admin ? [{ label: "Dashboard", run: () => setAdminOpen(true) }] : []),
    user ? { label: "Log out", run: logout } : { label: "Log in or sign up", run: signIn },
  ];

  return (
    <>
      <div className="bgArt" />
      <div className="bgVeil" style={{ opacity: veilOpacity }} />
      <div className="bgRays" aria-hidden="true" />
      {!calm && <Embers />}
      {hiddenFileInput}

      <div className="app">
        {sidebarOpen && <div className="sidebarBackdrop" onClick={() => setSidebarOpen(false)} />}
        <aside className={"sidebar" + (sidebarOpen ? " open" : "")}>
          <div className="brand">
            <div className="brandTitle">
              <Brand size={42} />
              <button className="sidebarCloseBtn" onClick={() => setSidebarOpen(false)} title="Close">
                <X size={15} />
              </button>
            </div>
          </div>

          <nav className="sidebarNav">
            {user ? (
              <div className="userRow">
                <button type="button" className="userOpen" onClick={() => setRoom({ settings: "profile" })} title="Your account">
                  <span className="userAvatar">
                    {user.avatar_url ? <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : initials(user.name)}
                  </span>
                  <span className="userMeta">
                    <span className="userName">{user.name}{user.plan === "pro" && <i className="proMark">Pro</i>}</span>
                    <span className="userEmail">{user.email}</span>
                  </span>
                </button>
                <button className="logoutBtn" onClick={logout} title="Log out">
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <div className="guestRow">
                <button className="navItem primary" onClick={signIn}>
                  <UserIcon size={16} />
                  Log in / Sign up
                </button>
                <p className="guestRowLabel">Sign in anytime to save this conversation to an account.</p>
              </div>
            )}

            <button className="navItem" onClick={() => setPaletteOpen(true)}>
              <Search size={16} />
              Find anything
              <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "}K</kbd>
            </button>
            <button className="navItem" onClick={newConversation} disabled={busy}>
              <SquarePen size={16} />
              New conversation
            </button>
            {recent.length > 0 && (
              <>
                <div className="navSectionLabel">Recent</div>
                <div className="recentList">
                  {recent.map((c) => (
                    <button
                      key={c.id}
                      className={"recentItem" + (chat.length > 0 && c.id === conversationRef.current ? " active" : "")}
                      onClick={() => openConversation(c.id)}
                      disabled={busy}
                      title={c.title}
                    >
                      {c.title}
                    </button>
                  ))}
                </div>
              </>
            )}
            {user && (
              <button className="navItem" onClick={() => setRoom({ saved: true })}>
                <Bookmark size={16} />
                Saved answers
              </button>
            )}
            <div className="navSectionLabel">The story</div>
            <button className="navItem" onClick={() => setRoom({ discover: "today" })}>
              <Telescope size={18} />
              Discover
            </button>
            <button className="navItem" onClick={() => setVoices({})}>
              <Drama size={18} />
              Drishti: every side
            </button>
            <button className="navItem" onClick={() => setLibrary({})}>
              <LibraryBig size={18} />
              Granthalaya
            </button>
            <button className="navItem" onClick={() => setMapOpen({})}>
              <MapIcon size={18} />
              Sacred Geography
            </button>
            <button className="navItem" onClick={() => setLegends({})}>
              <MapPin size={18} />
              Local legends
            </button>
            <button className="navItem" onClick={() => setAyodhyaOpen(true)}>
              <Landmark size={18} />
              Ayodhya Special
            </button>
            <div className="navSectionLabel">Reflect</div>
            <button className="navItem" onClick={() => setAtmaOpen(true)}>
              <Eye size={18} />
              Who am I?
            </button>
            <button className="navItem" onClick={() => setRoom({ quiet: true })}>
              <Feather size={18} />
              Questions to sit with
            </button>
            <button className="navItem" onClick={() => setShlokasOpen(true)}>
              <BookMarked size={18} />
              Sanskrit Shlokas
            </button>
            <button className="navItem" onClick={() => setAuraOpen(true)}>
              <Headphones size={18} />
              Daily Aura Cleaning
            </button>
            <div className="navSectionLabel">Ask</div>
            <button className="navItem" onClick={() => setSabhaOpen(true)}>
              <Users size={18} />
              Sabha of guides
            </button>
            <button className="navItem" onClick={() => setPromptsOpen(true)}>
              <Sparkles size={18} />
              Prompt Library
            </button>
            <button className="navItem" onClick={() => setScienceOpen({})}>
              <Atom size={18} />
              Scripture and science
            </button>
            <div className="navSectionLabel">Grantha</div>
            <button className="navItem" onClick={() => setRoom({ plans: true })}>
              <HandCoins size={18} />
              Plans
            </button>
            <button className="navItem" onClick={() => setContactOpen(true)}>
              <Mail size={18} />
              Contact
            </button>
            {user?.is_admin && (
              <button className="navItem" onClick={() => setAdminOpen(true)}>
                <LayoutDashboard size={16} />
                Dashboard
              </button>
            )}
            {user?.is_admin && (
              <button className="navItem" onClick={() => fileInputRef.current?.click()} disabled={busy}>
                <Upload size={16} />
                Upload PDFs
              </button>
            )}
            <p className="navHint">
              Every answer is grounded in the Ramayanas, the Gita, the Puranas, the Upanishads and the Vedanta
              texts indexed here, with source and page citations you can verify.
            </p>
          </nav>

          <AdSlot slot="sidebar" level={site.ad_level} />

          <div className="sidebarFooter">
            <button className="themeToggle" onClick={toggleTheme}>
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
              {isDark ? "Light mode" : "Dark mode"}
            </button>
            <button className="themeToggle" type="button" onClick={() => setRoom({ settings: undefined })}>
              <SettingsIcon size={16} />
              Settings
            </button>
          </div>
        </aside>

        <main className="main">
          <div className="topbar">
            <div className="topbarLeft">
              <button className="menuBtn" onClick={() => setSidebarOpen(true)} title="Menu">
                <Menu size={17} />
              </button>
              <div className="mobileBrand">
                <Brand size={36} />
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {nearlyOut && (
                <button type="button" className="guestPill" onClick={() => setRoom({ plans: true })}>
                  <b>{usage.remaining}</b> {usage.remaining === 1 ? "credit" : "credits"} left
                </button>
              )}
              {!user && (
                <span className="guestPill" data-testid="guestCounterTopbar">
                  <b>{guestInfo?.remaining ?? site.guest_limit}</b>/{guestInfo?.limit ?? site.guest_limit} free
                </span>
              )}
              {status?.type === "ok" && (
                <div className="statusOk">
                  <CheckCircle2 size={14} /> {status.text}
                </div>
              )}
              {status?.type === "bad" && (
                <div className="statusBad">
                  <AlertTriangle size={14} /> {status.text}
                </div>
              )}
              {chat.length > 0 && (
                <button className="clearChatBtn" onClick={clearChat} disabled={busy} title="Delete this conversation">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>

          {site.announcement && !dismissed && (
            <div className="announcement" role="status">
              <span>{site.announcement}</span>
              <button type="button" onClick={() => setDismissed(true)} title="Hide this"><X size={16} /></button>
            </div>
          )}
          {site.paused && <p className="announcement quiet" role="status">New questions are paused for a little while. Everything else is open.</p>}

          <div className={"chat" + (isLanding ? " isLanding" : "")} ref={chatRef}>
            {isLanding ? (
              <Landing composer={renderComposer("landing")} busy={busy} adLevel={site.ad_level} featured={site.featured} onAsk={ask} onOpen={openRoom} />
            ) : (
              <div className="chatColumn">
                {chat.map((m, idx) => {
                  const { answer, followUps } =
                    m.role === "assistant" ? splitFollowUps(m.content) : { answer: m.content, followUps: [] };
                  const voice = voiceById(m.meta?.persona || m.meta?.agent);
                  return (
                  <div key={idx} className={"row " + (m.role === "user" ? "user" : "assistant")}>
                    <div className={"avatar " + (m.role === "user" ? "user" : "assistant")}>
                      {m.role === "user" ? <UserIcon size={15} /> : <Logo size={34} />}
                    </div>
                    <div className={"bubble " + (m.role === "user" ? "user" : "assistant")}>
                      <div className="meta">
                        <span className="metaWho">
                          {m.role === "user" ? (user?.name || "You") : "Grantha"}
                          {m.role === "assistant" && (m.meta?.council || voice) && (
                            <span className="agentBadge">
                              <AgentIcon id={m.meta.council ? "council" : voice.id} size={12} />
                              {m.meta.council
                                ? m.meta.council.length > 3 ? "Full Sabha" : "Council"
                                : voice.id === "ishvara" ? "The divine voice, as scripture gives it" : voice.name}
                            </span>
                          )}
                        </span>
                        <span className="metaRight">
                          {m.role === "assistant" && Array.isArray(m.sources) && m.sources.length > 0 && (
                            <span
                              className="groundedBadge"
                              title="This answer is drawn from the passages listed below it"
                            >
                              <BookMarked size={11} /> Grounded · {m.sources.length}{" "}
                              {m.sources.length === 1 ? "passage" : "passages"}
                            </span>
                          )}
                          <span>{nowTs(m.ts)}</span>
                        </span>
                      </div>

                      {m.role === "assistant" && m.meta?.council?.length > 0 && <CouncilViews views={m.meta.council} />}

                      <div className="msgBody">
                        {m.role === "assistant" ? (
                          <AnimatedMarkdown text={answer} animate={m.animate} />
                        ) : (
                          <div>{m.content}</div>
                        )}
                      </div>

                      {m.role === "assistant" && <QuoteCheck quotes={m.meta?.quotes} />}
                      {m.meta?.science?.length > 0 && (
                        <p className="scienceLinks">
                          <Atom size={14} /> Research mentioned:{" "}
                          {m.meta.science.map((n) => (
                            <a key={n.id} href={n.url} target="_blank" rel="noreferrer">{n.source}</a>
                          ))}
                        </p>
                      )}

                      {m.role === "assistant" && followUps.length > 0 && (
                        <div className="followUps">
                          <b>
                            <Sparkles size={12} /> You might also ask
                          </b>
                          <div className="followUpList">
                            {followUps.map((q, i) => (
                              <button
                                key={i}
                                type="button"
                                className="followUpChip"
                                disabled={busy}
                                onClick={() => send(q, m.meta?.persona ? { persona: m.meta.persona } : {})}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {m.role === "assistant" && Array.isArray(m.sources) && m.sources.length > 0 && (
                        <div className="sources">
                          <div className="sourcesHead">
                            <b>Referenced in the text</b>
                            <button
                              type="button"
                              className="openPothi"
                              onClick={() => setLeaves({ sources: m.sources, startAt: 0 })}
                            >
                              <ScrollText size={13} /> Open the manuscript
                            </button>
                          </div>
                          <ul className="sourceList">
                            {m.sources.map((s, i) => {
                              const tier = relevanceTier(s.relevance);
                              return (
                                <li key={i} className="sourceItem">
                                  <button
                                    type="button"
                                    className="sourceOpen"
                                    title="Read this passage"
                                    onClick={() => setLeaves({ sources: m.sources, startAt: i })}
                                  >
                                    <span className="sourceFile">{displaySourceName(s.source_file)}</span>{" "}
                                    <span>— page {String(s.page ?? "unknown")}</span>
                                  </button>
                                  {typeof s.relevance === "number" && (
                                    <span className={"relevancePill " + tier}>
                                      {s.relevance === 1 ? "Key passage" : `${Math.round(s.relevance * 100)}% match`}
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      {m.role === "assistant" && m.id && (
                        <div className="answerFoot">
                          <Feedback key={m.id} messageId={m.id} initial={m.feedback} />
                          <AnswerActions message={m} text={answer} />
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })}

                {busy && (
                  <div className="row assistant">
                    <div className="avatar assistant">
                      <Logo size={34} />
                    </div>
                    <div className="bubble assistant">
                      <LiveAnswer scrollRef={chatRef} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {!isLanding && (
            <>
              {renderComposer("bar")}
              <p className="composerNote">Questions and feedback are saved and read to improve Grantha. Please leave out personal details.</p>
            </>
          )}
        </main>
      </div>

      <Suspense fallback={null}>
        {room && "settings" in room && (
          <Settings
            initial={room.settings} user={user} usage={usage} providers={site.providers} look={{ theme, textSize, manuscript, calm, veil: veilOpacity }}
            onLook={changeLook} onUser={setUser} onOpen={openRoom} onClose={() => setRoom(null)}
            onDeleted={() => { signedOut(); setStatus({ type: "ok", text: "Your account and everything in it has been deleted." }); }}
          />
        )}
        {room?.plans && <Plans user={user} onSignIn={() => { setRoom(null); signIn(); }} onClose={() => setRoom(null)} />}
        {room?.saved && <Saved onOpenConversation={(id) => { setRoom(null); openConversation(id); }} onClose={() => setRoom(null)} />}
        {(room?.discover || room?.universe) && (
          <Discover key={room.discover || room.universe} initial={room.discover} entry={room.universe} featured={site.featured} onClose={() => setRoom(null)} onAsk={ask}
            onOpen={(to) => { setRoom(null); openRoom(to); }} />
        )}
        {room?.quiet && <Manana key={room.quiet} initial={room.quiet} onClose={() => setRoom(null)} onAsk={ask} />}
        {paletteOpen && (
          <Palette rooms={roomList} onOpen={openRoom} onAsk={(text) => send(text)} onConversation={openConversation} onClose={() => setPaletteOpen(false)} />
        )}
        {shlokasOpen && <ShlokaLibrary onClose={() => setShlokasOpen(false)} onAsk={ask} />}
        {promptsOpen && <PromptLibrary onClose={() => setPromptsOpen(false)} onAsk={ask} />}
        {library && (
          <Granthalaya initialEntry={library.entry} initialSection={library.section} onClose={() => setLibrary(null)} onAsk={ask} />
        )}
        {/* Readers type their own questions here, so these are not marked as suggested. */}
        {voices && <Drishti initial={voices.persona} onClose={() => setVoices(null)} onAsk={(text, opts) => send(text, opts)} />}
        {scienceOpen && <Vijnana initial={scienceOpen.entry} onClose={() => setScienceOpen(null)} onAsk={ask} />}
        {atmaOpen && <AtmaVichara onClose={() => setAtmaOpen(false)} onAsk={ask} onOpen={(to) => { setAtmaOpen(false); openRoom(to); }} />}
        {sabhaOpen && <Sabha onClose={() => setSabhaOpen(false)} selected={guide} onSelect={setGuide} onAsk={ask} />}
        {leaves && (
          <Manuscript
            sources={leaves.sources}
            startAt={leaves.startAt}
            displayName={displaySourceName}
            onClose={() => setLeaves(null)}
          />
        )}
        {contactOpen && <ContactPanel onClose={() => setContactOpen(false)} />}
        {mapOpen && (
          <SacredMap initial={mapOpen.place} onClose={() => setMapOpen(null)} onAsk={ask} onLegend={(id) => setLegends({ id })} />
        )}
        {legends && (
          <Legends initial={legends.id} onClose={() => setLegends(null)} onAsk={ask} onMap={(place) => setMapOpen({ place })} />
        )}
        {ayodhyaOpen && <AyodhyaSpecial onClose={() => setAyodhyaOpen(false)} onAsk={ask} />}
        {auraOpen && <AuraCleaning onClose={() => setAuraOpen(false)} />}
        {adminOpen && <Dashboard onClose={() => setAdminOpen(false)} />}
      </Suspense>
    </>
  );
}
