import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  Upload,
  Paperclip,
  Send,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ScrollText,
  Users,
  Swords,
  Feather,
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
  Headphones,
  LayoutDashboard,
  Landmark,
  Orbit,
  LibraryBig,
  Eye,
  ChevronDown,
  Drama,
  Atom,
  SquarePen,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import api from "./api";
import AuthScreen from "./AuthScreen";
import ShlokaLibrary from "./ShlokaLibrary";
import PromptLibrary from "./PromptLibrary";
import ContactPanel from "./ContactPanel";
import AuraCleaning from "./AuraCleaning";
import AdSlot from "./AdSlot";
import AyodhyaSpecial from "./AyodhyaSpecial";
import Logo, { Brand } from "./Logo";
import Sabha, { AgentIcon } from "./Sabha";
import Granthalaya from "./Granthalaya";
import AtmaVichara from "./AtmaVichara";
import Manuscript from "./Manuscript";
import Drishti, { PersonaCard } from "./Drishti";
import Vijnana from "./Vijnana";
import StoryScroll from "./StoryScroll";
import CosmicSea from "./CosmicSea";
import PuranaLeaves from "./PuranaLeaves";
import PlaceMosaic from "./PlaceMosaic";
import Prose from "./Prose";
import Feedback from "./Feedback";
import LiveAnswer from "./LiveAnswer";
import { live } from "./live";
import { voiceById } from "./voices";
import { splitFollowUps } from "./answerText";
import { Embers, Mandala } from "./DivineAmbience";
import { agentById } from "./agentsData";
import { PERSONAS, personaById } from "./personasData";
import { SCIENCE } from "./scienceData";
import { ART, LIBRARY, artUrl, questionOfTheDay } from "./libraryData";

const SacredMap = lazy(() => import("./SacredMap"));
const Dashboard = lazy(() => import("./Dashboard")); // readers never need to download it

const THEME_KEY = "ramayana_helpbot_theme";
const VEIL_KEY = "ramayana_helpbot_veil";
const MANUSCRIPT_KEY = "ramayana_helpbot_manuscript";

// Shown as picture cards on the landing page; the rest are in the Granthalaya.
const LANDING_ENTRIES = ["jaya-vijaya", "agni-pariksha", "golden-deer", "hanuman"].map((id) =>
  LIBRARY.find((e) => e.id === id)
);

const LANDING_VOICES = ["ravana", "sita", "vali", "ishvara"].map(personaById);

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

// A short rotation of authentic Rama/Hanuman salutations for the landing
// greeting, rather than one fixed phrase forced to sit next to a raw first
// name (which reads oddly for short names/initials). Cycles by day of
// month rather than per-render/random, so it's stable across a visit but
// still changes day to day.
const SALUTATIONS = ["Jai Siya Ram", "Jai Shri Ram", "Jai Hanuman", "Ram Ram", "Jai Raghunandan"];
function todaysSalutation() {
  return SALUTATIONS[new Date().getDate() % SALUTATIONS.length];
}

/**
 * A short, necessary set of starting points — devotional in subject,
 * framed around what the text says and why it still matters.
 * Each chip is a bold "lead" phrase plus a muted continuation, ChatGPT-style.
 */
const PROMPT_CARDS = [
  {
    icon: <Users size={15} />,
    lead: "Who is Hanuman",
    rest: "and what does his devotion teach us?",
    prompt: "Who is Hanuman, and what does his devotion to Rama teach us?",
  },
  {
    icon: <ScrollText size={15} />,
    lead: "Rama's exile",
    rest: "— what does it teach about duty over comfort?",
    prompt: "What are the events leading to Rama's exile, and what does it teach about duty over comfort?",
  },
  {
    icon: <Orbit size={15} />,
    lead: "Worlds beyond ours",
    rest: "— what does the Ramayana say about other lokas?",
    prompt: "Does the Valmiki Ramayana describe multiple worlds or lokas, and what does it actually say about them?",
  },
  {
    icon: <Swords size={15} />,
    lead: "Dharma in the Ramayana",
    rest: "— how is it defined through the story?",
    prompt: "How does the Ramayana define dharma and duty through its story?",
  },
];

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
  const [authGate, setAuthGate] = useState(null); // null | "forced" | "voluntary"
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // {type: "ok"|"bad", text: string}
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [shlokasOpen, setShlokasOpen] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(null);
  const [ayodhyaOpen, setAyodhyaOpen] = useState(false);
  const [auraOpen, setAuraOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adLevel, setAdLevel] = useState(0);
  const [guide, setGuide] = useState(null); // null = automatic | an agent or persona id | "council" | "sabha"
  const [recent, setRecent] = useState([]); // [{ id, title, ts }], newest first
  const [sabhaOpen, setSabhaOpen] = useState(false);
  const [atmaOpen, setAtmaOpen] = useState(false);
  const [library, setLibrary] = useState(null); // null | { entry?: id, section?: id }
  const [leaves, setLeaves] = useState(null); // null | { sources, startAt }
  const [voices, setVoices] = useState(null); // null | { persona?: id }
  const [scienceOpen, setScienceOpen] = useState(null); // null | { entry?: id }
  const [manuscript, setManuscript] = useState(() => localStorage.getItem(MANUSCRIPT_KEY) === "on");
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
      .then((res) => setUser(res.data.user))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    // Public endpoint (no auth) — every visitor needs this to know what, if
    // anything, to render; only *changing* it is admin-gated.
    api
      .getAdLevel()
      .then((res) => setAdLevel(res.data.level))
      .catch(() => {});
  }, []);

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

  const toggleTheme = () => {
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const effectiveCurrent = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    setTheme(effectiveCurrent === "dark" ? "light" : "dark");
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

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setRecent([]);
      newConversation();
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
      const res = await api.chat(text, { conversation_id: conversationRef.current, ...who }, live.push);
      addMsg("assistant", res.data.answer, res.data.sources || [], { animate: !live.get().text, meta: res.data.meta, id: res.data.message_id });
      if (res.data.guest) setGuestInfo(res.data.guest);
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
        onCancel={authGate === "voluntary" ? () => setAuthGate(null) : undefined}
        guestLimit={guestInfo?.limit ?? 5}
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
      </div>
    </div>
  );

  const isLanding = chat.length === 0;
  const today = questionOfTheDay();
  const openStory = (to) => {
    if (to.persona) setVoices(to);
    else if (to.science) setScienceOpen({ entry: to.science });
    else setLibrary({ entry: to.entry });
  };

  return (
    <>
      <div className="bgArt" />
      <div className="bgVeil" style={{ opacity: veilOpacity }} />
      <div className="bgRays" aria-hidden="true" />
      <Embers />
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
                <div className="userAvatar">
                  {user.avatar_url ? <img src={user.avatar_url} alt="" /> : initials(user.name)}
                </div>
                <div className="userMeta">
                  <div className="userName">{user.name}</div>
                  <div className="userEmail">{user.email}</div>
                </div>
                <button className="logoutBtn" onClick={logout} title="Log out">
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <div className="guestRow">
                <button className="navItem primary" onClick={() => setAuthGate("voluntary")}>
                  <UserIcon size={16} />
                  Log in / Sign up
                </button>
                <p className="guestRowLabel">Sign in anytime to save this conversation to an account.</p>
              </div>
            )}

            {user?.is_admin && (
              <button className="navItem" onClick={() => fileInputRef.current?.click()} disabled={busy}>
                <Upload size={16} />
                Upload PDFs
              </button>
            )}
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
            <div className="navSectionLabel">The story</div>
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
            <button className="navItem" onClick={() => setAyodhyaOpen(true)}>
              <Landmark size={18} />
              Ayodhya Special
            </button>
            <div className="navSectionLabel">Reflect</div>
            <button className="navItem" onClick={() => setAtmaOpen(true)}>
              <Eye size={18} />
              Who am I?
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
            <p className="navHint">
              Every answer is grounded in the Ramayanas, the Gita, the Puranas, the Upanishads and the Vedanta
              texts indexed here, with source and page citations you can verify.
            </p>
          </nav>

          <AdSlot slot="sidebar" level={adLevel} />

          <div className="sidebarFooter">
            <button
              className="themeToggle"
              type="button"
              role="switch"
              aria-checked={manuscript}
              onClick={() => setManuscript((on) => !on)}
            >
              <ScrollText size={16} />
              Manuscript mode
              <span className={"switchTrack" + (manuscript ? " on" : "")} aria-hidden="true" />
            </button>
            <div className="sliderBlock">
              <div className="sliderLabel">
                <span>Background intensity</span>
                <span>{Math.round(veilOpacity * 100)}%</span>
              </div>
              <input
                className="opacitySlider"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={veilOpacity}
                onChange={(e) => setVeilOpacity(parseFloat(e.target.value))}
              />
            </div>
            <button className="themeToggle" onClick={toggleTheme}>
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
              {isDark ? "Light mode" : "Dark mode"}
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
              {!user && (
                <span className="guestPill" data-testid="guestCounterTopbar">
                  <b>{guestInfo?.remaining ?? 5}</b>/{guestInfo?.limit ?? 5} free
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

          {isLanding && <div className="scrollThread" aria-hidden="true" />}
          <div className={"chat" + (isLanding ? " isLanding" : "")} ref={chatRef}>
            {isLanding ? (
              <div className="landingWrap">
                <div className="hero">
                  <img className="heroScene" src="/ramayana-bg.jpg" alt="" />
                  <Logo size={104} className="heroLogo" />
                  <p className="landingEyebrow" lang="sa">ॐ श्री रामाय नमः</p>
                  <h1 className="landingTitle" data-testid="landingGreeting">
                    {todaysSalutation()}
                  </h1>
                  <p className="landingSubtitle">
                    Ask the Ramayana its hardest questions. Grantha answers from the texts themselves, and shows you
                    the page.
                  </p>
                </div>

                {renderComposer("landing")}

                <section className="dayQuestion" aria-label="Question of the day">
                  <button
                    type="button"
                    className="dayArt"
                    aria-label={`Read ${today.entry.title}`}
                    onClick={() => setLibrary({ entry: today.entry.id })}
                  >
                    {today.entry.image ? (
                      <img src={artUrl(today.entry.image)} alt={ART[today.entry.image].alt} />
                    ) : (
                      <Mandala />
                    )}
                  </button>
                  <div className="dayText">
                    <p className="dayLabel">Today's question</p>
                    <h2>{today.q}</h2>
                    <div className="dayActions">
                      <button type="button" className="btnPrimary" disabled={busy} onClick={() => send(today.q, { agent: today.agent })}>
                        Ask {agentById(today.agent).name}
                      </button>
                      <button type="button" className="quietBtn" onClick={() => setLibrary({ entry: today.entry.id })}>
                        Read the episode first
                      </button>
                    </div>
                  </div>
                </section>

                <CosmicSea onOpen={openStory} />

                <div className="landingSectionHead">
                  <h2>The Ramayana, unrolled</h2>
                </div>
                <StoryScroll onOpen={openStory} />

                <div className="landingSectionHead">
                  <h2>Walk where it happened</h2>
                  <button type="button" className="quietBtn" onClick={() => setMapOpen({})}>
                    Open the map
                  </button>
                </div>
                <PlaceMosaic onOpen={(place) => setMapOpen({ place })} onAyodhya={() => setAyodhyaOpen(true)} />

                <div className="landingSectionHead">
                  <h2>Hear their side</h2>
                  <button type="button" className="quietBtn" onClick={() => setVoices({})}>
                    All {PERSONAS.length} voices
                  </button>
                </div>
                <div className="landingGallery">
                  {LANDING_VOICES.map((p) => (
                    <PersonaCard key={p.id} persona={p} onClick={() => setVoices({ persona: p.id })} />
                  ))}
                </div>

                <div className="landingSectionHead">
                  <h2>Older than the epic</h2>
                  <button type="button" className="quietBtn" onClick={() => setLibrary({ section: "puranas" })}>
                    More from the Puranas
                  </button>
                </div>
                <PuranaLeaves onOpen={openStory} />

                <div className="landingSectionHead">
                  <h2>From the Granthalaya</h2>
                  <button type="button" className="quietBtn" onClick={() => setLibrary({})}>
                    See all {LIBRARY.length}
                  </button>
                </div>
                <div className="landingGallery">
                  {LANDING_ENTRIES.map((e) => (
                    <button key={e.id} type="button" className="libraryCard" onClick={() => setLibrary({ entry: e.id })}>
                      <img className="libraryCardArt" src={artUrl(e.image, true)} alt="" loading="lazy" />
                      <span className="libraryCardText">
                        <b>{e.title}</b>
                        <span>{e.question}</span>
                      </span>
                    </button>
                  ))}
                </div>

                <div className="landingSectionHead">
                  <h2>Beside the science</h2>
                  <button type="button" className="quietBtn" onClick={() => setScienceOpen({})}>
                    See all {SCIENCE.length}
                  </button>
                </div>
                <div className="scienceStrip">
                  {SCIENCE.slice(0, 3).map((n) => (
                    <button key={n.id} type="button" className="scienceCard" onClick={() => setScienceOpen({ entry: n.id })}>
                      <b>{n.title}</b>
                      <span>{n.scripture}</span>
                    </button>
                  ))}
                </div>

                <button type="button" className="atmaBanner" onClick={() => setAtmaOpen(true)}>
                  <span className="atmaBannerRings" aria-hidden="true">
                    <i /><i /><i /><i /><i />
                  </span>
                  <span>
                    <b>Who am I?</b>
                    <span>Five answers you may believe about yourself, and what Vedanta says is left without them.</span>
                  </span>
                </button>

                <div className="landingSectionHead">
                  <h2>Good places to start</h2>
                </div>
                <div className="suggestGrid">
                  {PROMPT_CARDS.map((p) => (
                    <button
                      key={p.lead}
                      className="suggestChip"
                      onClick={() => send(p.prompt)}
                      disabled={busy}
                      type="button"
                    >
                      <span className="suggestIcon">{p.icon}</span>
                      <span className="suggestText">
                        <span className="suggestLead">{p.lead}</span>{" "}
                        <span className="suggestRest">{p.rest}</span>
                      </span>
                    </button>
                  ))}
                </div>

                <AdSlot slot="landing" level={adLevel} />

                <button className="auraBanner" onClick={() => setAuraOpen(true)} type="button">
                  <span className="auraBannerIcon">
                    <Headphones size={18} />
                  </span>
                  <span className="auraBannerText">
                    <b>Daily Aura Cleaning</b>
                    <span>10–15 minutes of uninterrupted Sanskrit chanting, for a quiet home and a quiet mind.</span>
                  </span>
                </button>

                <div className="epigraphDivider" />
                <p className="epigraph">धर्मो रक्षति रक्षितः — "Dharma protects those who protect it."</p>
              </div>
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

                      {m.role === "assistant" && m.id && <Feedback key={m.id} messageId={m.id} initial={m.feedback} />}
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

      {shlokasOpen && (
        <ShlokaLibrary onClose={() => setShlokasOpen(false)} onAsk={(text) => send(text)} />
      )}
      {promptsOpen && (
        <PromptLibrary onClose={() => setPromptsOpen(false)} onAsk={(text) => send(text)} />
      )}
      {library && (
        <Granthalaya initialEntry={library.entry} initialSection={library.section} onClose={() => setLibrary(null)} onAsk={(text, opts) => send(text, opts)} />
      )}
      {voices && (
        <Drishti initial={voices.persona} onClose={() => setVoices(null)} onAsk={(text, opts) => send(text, opts)} />
      )}
      {scienceOpen && (
        <Vijnana initial={scienceOpen.entry} onClose={() => setScienceOpen(null)} onAsk={(text, opts) => send(text, opts)} />
      )}
      {atmaOpen && <AtmaVichara onClose={() => setAtmaOpen(false)} onAsk={(text, opts) => send(text, opts)} />}
      {sabhaOpen && (
        <Sabha
          onClose={() => setSabhaOpen(false)}
          selected={guide}
          onSelect={setGuide}
          onAsk={(text, opts) => send(text, opts)}
        />
      )}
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
        <Suspense fallback={null}>
          <SacredMap initial={mapOpen.place} onClose={() => setMapOpen(null)} onAsk={(text) => send(text)} />
        </Suspense>
      )}
      {ayodhyaOpen && (
        <AyodhyaSpecial onClose={() => setAyodhyaOpen(false)} onAsk={(text) => send(text)} />
      )}
      {auraOpen && <AuraCleaning onClose={() => setAuraOpen(false)} />}
      {adminOpen && (
        <Suspense fallback={null}>
          <Dashboard onClose={() => setAdminOpen(false)} adLevel={adLevel} onAdLevelChange={setAdLevel} />
        </Suspense>
      )}
    </>
  );
}
