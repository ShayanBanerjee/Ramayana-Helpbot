# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Grantha (askgrantha.com; formerly "Ramayana HelpBot" / "AyodhyaAI" — the repo/folder name is unchanged): a RAG chatbot over 26 indexed volumes: the Valmiki Ramayana plus related Hindu texts (the
Gita, several Puranas, the Upanishads, Ramcharitmanas — see `backend/data/` and README's "Index PDFs"
section). Flask backend does PDF ingestion → chunking → Chroma vector store → hybrid (BM25 + vector)
retrieval → cross-encoder rerank → OpenAI-generated grounded answers with citations, persisted per-user (or
per-guest — see below). React (Vite) frontend is a ChatGPT-style chat UI with its own login/signup screen.

Every message is routed by `classify_intent()` before retrieval — small talk gets a warm non-RAG reply,
off-topic questions get redirected, and only in-scope questions spend a retrieval pass. See `src/rag.py`.

Chat is **not** login-walled: anonymous visitors get a temporary guest session (a cookie, not an account) and
can ask up to `guest_limit` (5, a dashboard setting) questions before being asked to sign in; signing in reassigns that
guest session's messages to the new/existing account so the conversation carries over. See "Guest sessions"
below.

## Commands

### Backend (from `backend/`)
```bash
python -m venv .venv          # use Python 3.10–3.11 — some ML deps lack wheels for very new versions
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env          # then fill in OPENAI_API_KEY (and optionally OAuth client creds)

python app.py                  # runs Flask dev server on :8080 (debug mode from DevConfig)
python ingest.py               # CLI ingestion: loads PDFs from PDF_DIR (default ./data) into Chroma

python -m pytest                            # full backend test suite (offline, ~2s, all ML/network mocked)
python -m pytest --cov=src --cov=app        # with coverage
```

### Frontend (from `frontend/`)
```bash
npm install
npm run dev         # Vite dev server on :5173, proxies /api/* to localhost:8080 (changeOrigin: true)
npm run build
npm run preview

npm test            # vitest run (once)
npm run test:watch  # vitest watch mode
```

Both servers must be running for the app to work end-to-end (backend on 8080, frontend on 5173).

## Architecture

### Backend (`backend/`) — app factory + blueprints
- `app.py` — `create_app(config_object)` factory (not a module-level app). Wires Flask-SQLAlchemy, Flask-Login,
  and Authlib OAuth; registers Google/Facebook OAuth clients only if their client ID is set in config
  (`_register_oauth_providers`); creates DB tables; and — unless `SKIP_RAG_INIT` is set (true in `TestConfig`) —
  eagerly loads the embedding model, opens Chroma, and builds the hybrid retrieval index once via `_init_rag`,
  stashing them on `app.extensions["vectorstore"]` / `app.extensions["hybrid_index"]`. Registers `auth_bp` at
  `/api/auth` and `chat_bp` at `/api`. Run directly (`python app.py`) it builds a `DevConfig` app and serves it;
  tests instead call `create_app(TestConfig)` and never touch real ML models or the network.
- `src/config.py` — all env-driven settings (`BaseConfig`) plus `DevConfig` and `TestConfig` (in-memory SQLite,
  `SKIP_RAG_INIT=True`). Add new env-configurable behavior here, not as ad-hoc `os.getenv()` calls elsewhere.
- `src/extensions.py` — the shared `db` (SQLAlchemy), `login_manager` (Flask-Login), `oauth` (Authlib) singletons
  that blueprints import directly. `oauth._registry`/`oauth._clients` are process-global dicts — tests reset them
  in an autouse fixture (`tests/conftest.py`) so one test registering a provider can't leak into another.
- `src/models.py` — `User` (email/password_hash — null for OAuth-only accounts — /provider/avatar),
  `GuestSession` (temporary, unauthenticated conversation identity — see "Guest sessions" below), and `Message`
  (`sources_json` = citations, `meta_json` = retrieval metadata: model, contextualized search_query, chunk_count,
  top_relevance). `Message.user_id` and `Message.guest_session_id` are both nullable, with a DB-level
  `CheckConstraint` (`ck_message_single_owner`) enforcing that **exactly one** is set — this is enforced by
  SQLite itself, not just application code, so the invariant survives a bug in some future code path.
  `User.to_public_dict()` / `Message.to_public_dict()` are the only shapes the frontend ever sees.
- `src/auth.py` (`auth_bp`) — signup/login/logout/me as JSON endpoints (password hashing via
  `werkzeug.security`, already a Flask dependency); `/google` and `/google/callback`, `/facebook` and
  `/facebook/callback` via Authlib, each returning 503 with a message if that provider's client ID isn't
  configured rather than failing confusingly. A provider account is matched by its **subject id** (`Identity`), never by
  email alone: our sign-up doesn't verify addresses, so matching by email let somebody register a stranger's address and wait for
  them. An existing account is joined when the provider vouches
  for the address (a password set there before it was verified is then dropped), or when its owner connects it (`?link=1`). Admins must connect it.
  There is no Instagram login: Meta retired it.
  All four login paths (signup, login, both OAuth callbacks) call `_claim_guest_session_for(user)` right after
  `login_user()` — see "Guest sessions" below.
- `src/chat.py` (`chat_bp`) — `/health`, `/chat/history`, `/chat` (POST), `/chat/clear`, `/ingest`
  (POST, `@admin_required` from `src/permissions.py`: uploads join the index every reader searches). `/chat` and `/chat/history` work for **both**
  authenticated users and anonymous guests (see below) — there's no `@login_required` on them; the actor is
  resolved inline (`current_user.is_authenticated` vs. the `guest_id` cookie). Reads `hybrid_index`/`vectorstore`
  off `current_app.extensions` rather than a module global (this is what makes the route testable with a fake
  index injected per-test). `/ingest` calls `hybrid_index.refresh()` after adding new chunks to Chroma so BM25
  search can find them immediately without an app restart. An `answer_question()` failure (bad/missing API key,
  provider outage) is caught and turned into a clean `502 {"error": "..."}` — the user's question is already
  persisted by that point regardless, only the assistant reply is skipped.

### Guest sessions (temporary, pre-login chat)
Anonymous visitors are **not** shown a login wall. `chat.py`'s `_get_or_create_guest_session()` mints a
`GuestSession` row and hands the browser an opaque UUID in a plain (non-auth) `guest_id` cookie
(`GUEST_COOKIE_NAME` / `GUEST_COOKIE_MAX_AGE` = 7 days) the first time they chat. Each `/api/chat` call from
that cookie increments `GuestSession.message_count`; once it reaches the `guest_limit`
setting, `/api/chat` returns `403 {"error": "guest_limit_reached", "guest": {...}}` instead of
processing the question (the question is **not** persisted in this case — the frontend rolls back its
optimistic UI add to match). Clearing chat (`/chat/clear`) does not reset the quota — `message_count` is only
ever touched by `/api/chat`.

Signing in (any of the four paths in `auth.py`) calls `_claim_guest_session_for(user)`, which reassigns every
`Message` row from `guest_session_id=<gs.id>` to `user_id=<user.id>` (one at a time, not a bulk UPDATE — see
the docstring for why), stamps `GuestSession.claimed_by_user_id`/`claimed_at` (kept as an audit row, not
deleted), and clears the `guest_id` cookie on the response so it can't be reused. The frontend does nothing
special here: the transcript stays on screen, and its conversation id now belongs to the account.
- `src/retrieval.py` — `HybridIndex`: merges BM25 keyword search (`rank_bm25`, in-memory index rebuilt from the
  full Chroma corpus via `.get()`) with Chroma vector search, then **re-ranks the merged candidates with a
  cross-encoder** (`sentence-transformers.CrossEncoder`, model configurable via `RERANKER_MODEL`) before
  threshold-filtering down to `k`. Falls back to raw vector-relevance scores if the cross-encoder can't load
  (offline / model not cached) rather than failing the request, and falls back to the top-3 raw candidates if
  nothing clears `score_threshold` (better a weak answer than a hard "no context" on a borderline question).
  Tokenization (`_tokenize`) includes the Devanagari Unicode block so Sanskrit/Hindi terms aren't dropped by a
  latin-only word regex.
- `src/keywords.py`: the same scores as `rank_bm25`, about a hundred times faster (a test compares them). `HybridIndex` also remembers the last 512
  searches until `refresh()`. The overview's counts are kept for `STATS_CACHE_SECONDS`.
- `src/moderation.py` — `check()` returns `None`, `BLOCKED` or `DISTRESS`, and calls OpenAI's moderation endpoint (`omni-moderation-latest`, a
  separate free classifier from the chat model) and is the very first check in `answer_question()`, ahead of
  intent classification — a hateful/abusive message short-circuits to `MODERATION_BLOCKED_RESPONSE` with
  `meta["intent"] = "blocked"` before any other LLM call runs. **Fails open** (treats the message as clean) on
  any API error, so a moderation-endpoint outage degrades to "no extra filter" rather than breaking chat
  entirely. Tests monkeypatch `src.rag.check` (see `conftest.py`'s autouse
  `_default_moderation_passthrough`) rather than hitting the real endpoint.
- `src/rag.py` — `answer_question()` first calls `classify_intent()` (one cheap LLM call, `INTENT_CLASSIFIER_PROMPT`)
  to route the message into `SMALLTALK` / `RAMAYANA` / `OFF_TOPIC` *before* any retrieval happens — this is what
  makes the bot handle "hi" naturally instead of forcing a grounded-context answer, and what makes it politely
  decline unrelated questions instead of attempting them. `OFF_TOPIC` returns the canned `OFF_TOPIC_RESPONSE`
  immediately (no further LLM call); `SMALLTALK` gets one more LLM call against `SMALLTALK_SYSTEM_PROMPT`, still
  no retrieval. Only `RAMAYANA` (the default on any unparseable classifier response — a classifier hiccup must
  never block a legitimate content question) proceeds to the existing pipeline: `contextualize_question()`
  rewrites a follow-up ("what about his brother?") into a standalone query using the last few chat turns
  (no-op, no LLM call, when there's no history), then `HybridIndex.retrieve()`, then `ChatOpenAI`
  (`OPENAI_MODEL`, temperature=0). Always returns the same 3-tuple `(answer, sources, meta)` regardless of
  branch — `meta["intent"]` records which one ran; `sources` is `[]` for the two non-`RAMAYANA` branches. Sources
  are deduped by (file, page) keeping the highest-relevance occurrence, sorted by relevance descending; `meta`
  is what `chat.py` persists into `Message.meta_json`.
- **Cosmology / "multiverse" questions** — the Valmiki Ramayana never uses the word "multiverse", so a plain
  search for it finds nothing. `rag.py`'s `is_cosmology_question()` detects such questions; `expand_cosmology_query()`
  appends the text's own vocabulary (loka, triloka, Svarga, Patala, Brahmaloka…) to the *search* query only, and
  `prompts.COSMOLOGY_GUIDANCE` + system rule 8 make the model answer in that vocabulary, say what the text does
  and doesn't state, and never present modern physics as scripture. `meta["cosmology"]` records it. The classifier
  prompt names cosmology explicitly so "multiverse" isn't mis-routed to `OFF_TOPIC`. The "Worlds & Cosmology"
  prompt-library category (`promptData.js`) and the landing chip feed this path.
- `src/prompts.py` — `SCOPE_PHRASE` is the single source of truth for what this assistant claims to cover,
  interpolated into `BASE_SYSTEM_PROMPT`, `INTENT_CLASSIFIER_PROMPT`, `SMALLTALK_SYSTEM_PROMPT`, and
  `OFF_TOPIC_RESPONSE` — **update it, not each string separately, whenever `backend/data/` gains a new text**.
  This isn't hypothetical: the scope string once said "Ramayana + connected Puranas" for a while after the
  Gita/Upanishads/Ramcharitmanas were ingested, which made the classifier route genuine in-corpus questions
  ("what does the Gita say about...") to `OFF_TOPIC` — a real bug, caught by live-testing after ingestion,
  not by the test suite (the tests mock the classifier, so they can't catch a scope-wording mismatch).
  `BASE_SYSTEM_PROMPT` (strict grounding, every claim traceable to a chunk internally but never printed as
  `[Chunk N]` in the visible answer, no fabricated citations) + `INTENT_CLASSIFIER_PROMPT` /
  `SMALLTALK_SYSTEM_PROMPT` / `OFF_TOPIC_RESPONSE` (topic routing, see `rag.py`) + `USER_PROMPT_TEMPLATE`
  (Answer / You-might-also-ask sections — no separate Sources section in the LLM's own output; the frontend's
  structured `sources` panel is the only citation UI). Plain string constants — edit directly to change
  tone/precision behavior.
- `src/vectorstore.py` — Chroma pinned to `hnsw:space: cosine` so relevance scores are bounded/comparable.
  Only affects newly-created collections — delete `backend/chroma_store/` and re-ingest to pick this up on an
  older store.
- `src/ingestion.py` — `PyPDFium2Loader` (pypdf dropped every space in several books; don't go back) + `RecursiveCharacterTextSplitter` (chunk_size=800,
  overlap=200, `।` danda included as a separator for Indic text), shared between `ingest.py` (CLI) and
  `POST /api/ingest` via `ingest_pdfs_into_vectorstore()`.

### Model, concurrency and streaming
- `src/llm.py` is the only door to the model: `get_llm()` returns a client for `LLM_PROVIDER` (openai, ollama, lmstudio,
  llamacpp, vllm) behind one process-wide semaphore. Never construct `ChatOpenAI` elsewhere, and never send
  `OPENAI_API_KEY` to a local provider. The default is `gpt-6-luna` with `reasoning_effort=none` (`OPENAI_REASONING_EFFORT`).
- `src/listener.py` reads who is asking (heavy-heart, child, playful, sceptic, scholar, open) from their own words and sets
  the tone. Never jokes with a heavy heart. Humour rules are 15 to 17 in `BASE_SYSTEM_PROMPT`.
- `src/cache.py` reuses answers to opening questions, through the `CachedAnswer` table so every worker shares them. An answer
  is stored only when the request says `suggested: true`, which `App.jsx`'s `ask()` sends for wording that is ours. Never send
  it for typed text. The key includes a fingerprint of every file that shapes answers: add new ones to `_SHAPES_ANSWERS`.
- `rag.answer_question(..., emit=)` reports `stage` / `agent` / `token` events from several threads. `chat.py` runs it on a
  worker thread, streams the events as NDJSON, and saves the answer even if the reader leaves. `chat_slots` sheds load.
- Things shared between threads are locked for a reason: the embedder and cross-encoder (`retrieval.py`), pdfium
  (`ingestion.py`, which crashes the process if used from two threads), and guest quota (one conditional UPDATE).
- `src/quotes.py` checks quotations in an answer against its passages; the UI shows the result.
- Conversations: `Message.conversation_id` comes from the browser and lives only in memory there, so **a reload starts a
  clean page** and old conversations are under "Recent". Null means "from before conversations". `app.py` adds the
  column to existing databases.

### Points of view and science
- `src/personas.py` (16 characters, including `ishvara`, the divine view) mirrors `frontend/src/personasData.js`;
  `src/science.py` mirrors `scienceData.js`. Tests fail if ids drift. Check every quotation against its cited PDF page.
  Characters use `VOICE_PROMPT_TEMPLATE` and `VOICE_FINAL_CHECK`, not the guides' template: they speak instead of reporting. An example
  question in a prompt gets copied word for word, so describe what is wanted. God's voice is always labelled as composed from scripture. Science notes need a source link, and must claim neither
  that the ancients knew it nor that scripture is debunked.

### Guides, landmarks and the library
- `src/agents.py`: fourteen guides (Nyaya, Maithili, Atman, Katha, Loka, Tulana, Sarathi, Vijnana, Bhakta, Tarka, and the four who draw: Chitra, Vamsha, Yatra, Krama). They are lenses on the one
  grounded pipeline (prompt guidance, preferred books, search terms), routed by regex. `council=True` asks three
  guides and then synthesises. Ids are mirrored in `frontend/src/agentsData.js`; keep both in sync.
- Drawings: a guide's `figure` has it write one fenced block (`tree`, `timeline`, `map`), which `src/figures.py` checks (names must be in
  the passages, in any old spelling; places must be on offer) and `Figure.jsx` / `MapFigure.jsx` draw. Only that guide's kind survives;
  councils and characters draw nothing. `PLACES` mirrors `sacredGeography.js`. Chitra shows up to four paintings and works from the `look`
  notes in `art.json`: write one only with the picture in front of you. After a prompt change, read real trees: the machine check
  catches invented names, not a true name on the wrong branch.
- `src/vocabulary.py`: `bridge()` maps readers' words to the books' words ("agni pariksha" appears in none of them)
  and pins **landmarks**, hand-checked (file, printed page) pairs that always lead the context with relevance 1.
  Replacing a PDF can shift its pages, so re-check its landmarks and the citations in `libraryData.js`.
- `books_for()` in the same file: a question that names a book is answered from that book, and one that names somebody in the
  epic leans on the Ramayana texts. Prose summaries in the Puranas outrank Griffith's verse, so pin the scene itself when a
  common question misses it. A topic's `meaning` also reaches the model (`TOPIC_NOTE`) to say who is speaking: keep it true.
- `quietData.js` / `Manana.jsx` ("Questions to sit with"): read the page before writing an answer, and give each `ask` its landmark;
  `tests/test_vocabulary.py` checks the pairing. `Tale.jsx` is the page for one story, shared with `Discover.jsx`.
- `src/corpus.py`: `may_show_passage()` is an allowlist. Uploads and books of unconfirmed copyright get
  `passage: null`. Never widen it without checking the licence.
- Moderation must let violence through as a topic: the epic is a war story, and "Why did Rama kill Bali?" was once
  blocked. Self-harm intent returns `DISTRESS_RESPONSE` with helplines.
- `frontend/src/legends.json` holds the local legends, read by `Legends.jsx` (through `legendsData.js`) and by
  `src/legends.py`, which hands the model a legend the question names. `scripture` is what a book records, with a page that was
  read; `told` is folk tradition. Never move a claim from the second to the first.
- Frontend: `Landing.jsx` (the start page), `Granthalaya.jsx` + `libraryData.js` (essays, every quotation checked against its cited page),
  `AtmaVichara.jsx` (Who am I?), `Sabha.jsx` (guide picker), `Drishti.jsx` (points of view), `Vijnana.jsx` (science),
  `StoryScroll.jsx` (the painted strip, moved only by the reader), `LiveAnswer.jsx` + `live.js` (progress and streamed text, outside React state), `Manuscript.jsx` (cited passages), `DivineAmbience.jsx`
  (embers, petals, mandala; respect reduced motion). Manuscript mode is `data-manuscript` on `<html>`.

### Pictures, feedback, superuser and dashboard
- `frontend/src/art.json` is the one picture catalogue, read by `libraryData.js` (`ART`) and by `backend/src/art.py`, so
  the backend needs the frontend folder beside it. Add works with `backend/scripts/add_art.py` (CC0 only); look at the
  picture before writing its `alt`. `keys` name what is shown: a key matches when all its words are in the question.
- Answers carry pictures as `![](art:<id>)`. Code offers up to 4, the model places them, `art.keep_valid()` drops anything
  not offered. Render model text only through `Prose.jsx`, which draws nothing but our own ids. Small models obey the
  picture instruction only when it comes last in the prompt, after `FINAL_CHECK`.
- `Feedback` is keyed by message id. SQLite reuses ids, so whatever deletes messages must delete their feedback first.
- Superusers come from `backend/scripts/create_superuser.py` (`User.is_superuser`) or from `SUPERUSER_EMAIL` /
  `SUPERUSER_PASSWORD` in `.env` (`src/superuser.py`, re-read when the file changes). Ranks: `is_owner` (superuser) > admin with `powers` (`src/roles.py`) > reader.
  Guard routes with `superuser_required` or `power_required("…")`; `tests/test_roles.py` lists what every dashboard route needs, so a new one goes there.
  `ADMIN_EMAILS` are admins with all powers, not superusers. Admins never see a superuser's account or chats. `useRank()` hides controls; only the server refuses. Never print, log or commit a password.
  Session ids are `"<id>.<stamp of the password hash>"`, so changing a password signs out old sessions. `is_admin` = has any
  power now; `is_staff` also while admins are suspended. The addresses in `ADMIN_EMAILS` can't be signed up, since emails aren't verified.
- `src/admin.py` / `Dashboard.jsx` (lazy-loaded): a session is `(user_id, guest_session_id, conversation_id)`, addressed by
  its first message id. CSV cells go through `_cell()`, because readers write them and spreadsheets run formulas.
- The start page scrolls at the reader's pace: nothing is pinned or tied to the wheel (scenes that were made it ~19 screens
  long). Sections settle in once through `useReveal.js` and `data-reveal`. `.chat.isLanding` is a size container, so use
  `cqw`/`cqh`, not `vw`/`vh`.
- Rooms are lazy (`ROOMS` in `App.jsx`) and fetched when the page goes idle, so tests must `findBy` what is inside one. Cards
  the start page shares with rooms live in `cards.jsx`.

### The answer page, tiers and restrictions
- `Exchange.jsx` draws one question and its answer (and holds `AnimatedMarkdown`); `answerText.js`'s `readAnswer()` splits the model's text into
  answer, `lenses` and follow-ups by heading, so the headings in `prompts.LENSES` and there must match. The two reflections are thinking, never
  findings: one sentence each, folded under the answer (`Lenses`; the reader found more too prominent), and skipped for a heavy heart, a child or a character. The third follow-up
  is sent as the reader's own words, so it must be written in the first person.
- `lampsData.js` is the start page's "One old line, today" (quotations come from the checked `quietData.js`) and the comparison with web search.
  `sourceNames.js` holds `SOURCE_DISPLAY_NAMES`. `shareCard.js` draws a quotation as a PNG in the browser.
- Settings with a `tier` exist once each for guest, member and pro (`_for_each` in `site_settings.py`); read them through `tier_of(user)`.
- `src/gate.py`: visits and restrictions. A restriction stops asking and new accounts, never reading, never superusers, and never the network of
  whoever sets it. What it keeps and for how long (`forget()`) is promised in `public/privacy.html`: change both together. Addresses are never sent out
  to be located.
- `src/discounts.py`: a sale, a code, or a gift of days. A discount that would lose money needs `anyway`. Checkout sends the price the reader saw and
  is refused if it has changed.
- `DashPower.jsx`: the People audience, Tiers, Discounts and Restrictions panels.
- The Samaveda chants (vamadevyam, rathantaram, brihat) are CC BY-SA 4.0: keep the credit, licence and "changed" note in `chants.js` / `AuraCleaning.jsx`.

### Accounts, plans and money
- `src/security.py` runs on every request: Origin check on anything that changes state, headers, size limits. Give new public
  POST routes `@limited(times, seconds)` and read input with `body()` / `text()`. `src/accounts.py` holds sign-in records, reset
  links, export and deletion: a new table with personal data must be added to both `export` and deletion there.
- `src/site_settings.py` is the one registry of what the dashboard can change. Add a setting there and the control draws itself.
- `src/plans.py`: credits. `spend` before the answer, refund if it fails; reused answers are free. Only Pro and admins choose
  a model (`plans.CHOICES`). `src/ledger.py` tallies tokens per model with `PRICES`: a new model needs its price there.
- `src/billing.py`: only Razorpay's **signed webhook** makes somebody Pro, never the browser. `src/finance.py` does the sums; a test
  fails if the default plan's margin drops under 40% with every credit spent.
- `src/upkeep.py` backs up SQLite with its own backup API. The database page is read-only and never shows password hashes.
- Every admin action goes in `Event` (the Diary). `/me` never returns more than `to_public_dict()`.
- Frontend: `stories.js` is one list of every story and gives each its turn by day (`storiesFor`, `turn`); a new kind of story
  belongs in it. `universeData.js` has the tales of the sky and the scholars' shelf: quotations are checked on their page, and
  the findings beside them must not be presented as confirming scripture. `Palette.jsx` is ⌘K. `DashPanels.jsx` / `dashParts.jsx`: one
  series and one colour per chart (the two accents fail a colour-blindness check as a pair), numbers always beside the marks.
- `data-calm` on `<html>` stops all motion; `data-large` enlarges answers. Animating anything inside an SVG or a `box-shadow` repaints
  every frame: use `steps()` or an opacity on a pseudo-element, and measure.
- `deploy/templates/headers.conf` is the site's Content-Security-Policy. `npm run preview` sends the same headers: a new outside
  host for scripts, fonts or images has to be added there.
- Tests mock the API with `src/testApi.js`, which covers every function in `api.js` by itself.

### Deployment (`deploy/`)
- `deploy.sh` runs on the developer's computer, `server.sh` on the server, each step is a file in `steps/`, and nginx and systemd files are
  templates with `__NAME__` placeholders. Config is `deploy/config.sh` (ignored by git: the repository is public). Run `deploy/test.sh` after any change.
- Steps must be repeatable. Never call one as `( … ) || die`: bash then ignores `set -e` inside it.

### Backend tests (`backend/tests/`)
- `conftest.py` — `app`/`client` fixtures build a fresh `TestConfig` app per test (in-memory SQLite, dropped
  after); `FakeLLM` and `FakeHybridIndex` stand in for `ChatOpenAI`/`HybridIndex` so no test touches OpenAI,
  HuggingFace, or a cross-encoder download. `fake_hybrid_index` fixture also sets a non-`None` sentinel
  `vectorstore` so the `/api/ingest` "is RAG configured" check passes without a real Chroma instance.
  `_reset_oauth_registry` (autouse) clears the process-global Authlib registry between tests.
- Coverage is ~86%; the uncovered lines are real OAuth callback network calls and the real `_init_rag` model
  loading — intentionally not unit-tested, since faking them wouldn't test anything real and hitting the real
  network/models in a "unit" suite isn't worth the flakiness.

### Frontend (`frontend/`)
- `src/api.js` — the only place that talks to the backend (`axios` instance, `withCredentials: true` so the
  Flask session cookie flows). Every component calls through `api.*`, never raw `axios`.
- `src/App.jsx` — top-level component. `user` state is `undefined` (loading) → shows `.loadingSplash`; once
  resolved, `null` (anonymous/guest) and a user object both render the **same** main chat shell — there is no
  forced login wall (see "Guest sessions" in the backend section). `authGate` state (`null | "forced" |
  "voluntary"`) is what actually swaps in `<AuthScreen>`: `"forced"` when the backend 403s with
  `guest_limit_reached`, `"voluntary"` when a guest clicks "Log in / Sign up" themselves (and can cancel back
  via `onCancel`). `guestInfo` (`{remaining, limit}`, from `/api/chat/conversations`'s and `/api/chat`'s `guest` field)
  drives the counter pills in the sidebar and topbar. On `send()`, a `403 guest_limit_reached` response pops the
  just-added optimistic user message back off (the backend never persisted it either) before opening the gate.
  Chat is **not** stored in `localStorage` — it's server-side, listed via `/api/chat/conversations` whenever
  `user` changes; a conversation loads only when opened from "Recent".
  `localStorage` is only used for two device-level UI prefs: `ramayana_helpbot_theme` and `ramayana_helpbot_veil`.
  `STARTERS` in `Landing.jsx` holds the start page's 3 suggestion chips; `promptsOpen` opens the full `<PromptLibrary>`. `shlokasOpen`/`promptsOpen` state render `<ShlokaLibrary>`/`<PromptLibrary>` as full
  overlays; both `onAsk` props are just `send(text)` — asking from a card is identical to typing a question,
  it just pre-fills and submits it, so it goes through the same guest-quota/intent-routing/history path as
  anything else. `SOURCE_DISPLAY_NAMES` maps known indexed PDF filenames to a readable citation title (e.g.
  `valmiki_ramayana_griffith.pdf` → "Valmiki Ramayana (Griffith)") — add an entry here whenever a new text is
  ingested, or the citation panel falls back to a de-slugged raw filename.
- `src/shlokas.js` — static, hand-curated data (not fetched from the backend or RAG'd): `PERSONAS` (id/label/blurb,
  5 of them: Seva & Devotion, Modern Professional, Family & Parenting, Student & Learner, Facing Hardship) and
  `SHLOKAS` (each tagged with a `persona`, plus `devanagari`/`transliteration`/`translation`/`source`/
  `explanation`). Every verse cites its exact Kanda/Sarga/verse (Valmiki) or is explicitly labeled as a
  Tulsidas/Hanuman Chalisa verse — **never misattribute a non-Valmiki verse to Valmiki** if extending this list;
  verify any addition against a primary source the way the existing entries were (sanskritdocuments.org,
  hanuman-chalisa.com) rather than generating verses from memory.
- `src/ShlokaLibrary.jsx` — persona-tabbed modal reading from `shlokas.js`. `src/promptData.js` /
  `src/PromptLibrary.jsx` — the same pattern, category-tabbed, for a fuller prompt library beyond the landing
  chips. Both are purely presentational plus one `onAsk` callback — no network calls of their own. **Naming
  note:** the data files are `shlokas.js` / `promptData.js`, not `Shlokas.js` / `PromptLibrary.js` — macOS's
  case-insensitive filesystem will silently resolve an import to the wrong file if a data module and a
  same-named component only differ by case (this actually happened once — `promptLibrary.js` collided with
  `PromptLibrary.jsx` and broke the build with a confusing "no default export" error).
- `src/Logo.jsx`: the mark, a lotus whose heart is a lamp flame, opening from a book, gold on a dark red tile. Paths live in
  `src/mark.json`; under 30px a simpler cut is drawn. `<Brand>` is the lockup with the name. `public/favicon.svg`, `icon-192.png`,
  `icon-512.png`, `apple-touch-icon.png`, `share.jpg` and the inline `#boot` splash in `index.html` are copies of the same
  paths: keep them in sync. `main.jsx` fades `#boot` out after React's first paint.
- `src/AuthScreen.jsx` — login/signup form (client-side validation mirrors the backend's: email regex, 8-char
  password minimum) plus Google/Facebook OAuth buttons (plain `<a href="/api/auth/google">` — a full navigation,
  not an XHR, since OAuth requires a real browser redirect), shown only for providers that `/api/site` says are set up. Accepts `gateReason` (defaults the tab to
  "signup" and shows `.gateBanner` when `"forced"`) and `onCancel` (renders a "Continue as guest" link).
- Styling is a single global stylesheet (`src/styles.css`), a CSS-custom-property design-token system: light
  values on `:root`, dark overrides under both `@media (prefers-color-scheme: dark)` (system default) and
  `:root[data-theme="dark"]` (explicit toggle) — any new color must be added as a token in both places. Buttons use
  `--button`/`--button-hover`/`--button-text`; text is never under 13px and labels are not uppercase. Two
  accent roles are used consistently — `--accent` (antique temple gold) and `--accent-2` (calming sacred blue,
  echoing Rama's traditional complexion) — don't add a third. `--font-hand` (Amita, a reed-pen hand in Latin and Devanagari) is for greetings, section headings and blessings;
  `--font-serif` (Cormorant Garamond) for card titles and quotations; body and UI chrome stay in `--font` (sans).
- `frontend/public/ramayana-bg.jpg` (landing hero; the page background is its softened copy) is a crop of "Rama, Sita, and Lakshmana in the
  forest", Kangra, c. 1830 (Cleveland Museum of Art, CC0, accession 1989.332). Keep it git-tracked, and confirm any
  replacement is public domain/CC0. Art direction: authentic historical paintings only, nothing film-like.
- Background art is two separate layers: `.bgArt` (`ramayana-bg-soft.jpg`, blurred beforehand so nothing is blurred live) and `.bgVeil` (a gradient
  overlay whose `opacity` inline style is driven by the sidebar's background-intensity slider, `veilOpacity`
  state in `App.jsx`) — this is what makes the veil strength independently adjustable rather than baked into
  a single flattened background. `--veil-1/2/3` tokens are fully-opaque solid colors for exactly this reason;
  don't reintroduce alpha into them or the slider's range stops being meaningful.
- Sidebar collapses to an off-canvas drawer (`.sidebar.open` + `.sidebarBackdrop`) below 980px.
- `AuraCleaning.jsx` plays `chants.js` over `tanpura.js`, a drone made in the browser and tuned to each chant's `sa` (measured from the recording).
  The files in `public/audio/temple/` are made by `backend/scripts/master_chants.py` from the originals in `backend/scripts/chants/`: edit neither by
  hand, and give changed audio a new name, since browsers keep it. The session reads the clock and does not count ticks, which hidden tabs slow down.
- `src/ContactPanel.jsx`: contact, scope, and the credits for every picture (built from `art.json` and `placePhotos.json`).
- `src/Room.jsx` is the shell of every sub-section (banner, Sanskrit title, tabs, back, close, Escape). Build new sections
  in it. `src/pictures.jsx` resolves picture ids: an `art.json` id, or `place:<id>` for `placePhotos.json`. Show `<Credit>`
  with every place photo; the CC BY and BY-SA licences require it.
- `src/sacredGeography.js` / `src/SacredMap.jsx` (lazy-loaded): 43 places (Bengal has its own group and zoom) by real latitude and longitude on a Web Mercator map.
  `backend/scripts/make_map.py` draws `public/sacred-map.jpg` and `mapRivers.json` from Natural Earth (public domain, no modern
  borders); `at()` must keep the same projection and bounds. `placesIn("road")` is Rama's road **in narrative order**: Prayag
  comes before Chitrakoot. `layNames()` keeps names off pins and off each other. Distances are straight lines and say so.
  Folklore is worded as tradition. Page citations were checked against Griffith. Add photos with
  `backend/scripts/add_place_photo.py` and look at each one: Commons titles are sometimes a different temple.
- `AnimatedMarkdown` (in `Exchange.jsx`) fakes a word-by-word reveal for answers that arrived whole, such as small talk
  (streamed answers and history use `animate=false`) by growing a visible-character
  count on a `setInterval` and re-rendering the growing substring through `ReactMarkdown` each tick. **Must
  stay idempotent** — schedule fresh and always clear on cleanup — rather than guard itself with a "did this
  already start" ref: this app renders through `<React.StrictMode>` (`main.jsx`), whose dev-mode
  mount→cleanup→mount replay will clear the first interval and then have a start-once guard block the second
  mount from ever scheduling a replacement, silently leaving every answer stuck at zero visible characters.
  This isn't hypothetical — it shipped once and was only caught by an end-to-end Playwright check that waited
  for real rendered text, not by the test suite (jsdom doesn't replay StrictMode's double-invoke the same way).

### Frontend tests (`frontend/src/*.test.jsx`)
- Vitest + jsdom + React Testing Library (`vite.config.js`'s `test` block; setup file `src/setupTests.js`).
  `./api` is mocked with `vi.mock` in every test file — no test hits a real network call.
- A submit `<button type="submit">` inside a form must be triggered with `fireEvent.submit(form)` in these
  tests, not `userEvent.click(button)` — the jsdom/user-event combo here doesn't reliably fire the form's
  native submit-on-click behavior; direct `fireEvent.submit` is what actually exercises the `onSubmit` handler.

## Key behaviors to preserve
- RAG components live on `app.extensions`, not module globals — routes must read them via `current_app.extensions`
  so tests can inject fakes per-app-instance.
- `/api/chat` and `/api/chat/history` intentionally allow BOTH authenticated users and anonymous guests — don't
  add `@login_required` back to them. `/api/ingest` stays `@admin_required`: an upload is searchable by everyone.
- The `Message.user_id` / `Message.guest_session_id` "exactly one set" invariant is enforced by a DB
  `CheckConstraint`, not just Python — any new code path that creates a `Message` must set exactly one, or the
  insert raises `IntegrityError` (by design; don't work around it by relaxing the constraint).
- `ingest_pdfs_into_vectorstore()` stays the single ingestion entrypoint shared by the CLI and the route; after
  it runs against the live app, `hybrid_index.refresh()` must also run or BM25 search won't see the new chunks.
- Two scale bugs already bit this corpus once (both fixed, both worth not reintroducing): `add_documents()`
  batches at `batch_size=2000` (default) rather than passing the whole chunk list — Chroma rejects a single
  call above its configured max (~5,461 seen locally); and `_fetch_all_documents()` in `retrieval.py` paginates
  Chroma's `.get()` with `limit`/`offset` rather than one unbounded call — SQLite errors with "too many SQL
  variables" past a few thousand rows. Both were silent at single-book (~4k chunk) scale and only surfaced
  once the corpus reached ~29k chunks across 11 books — if extending either code path, keep the paging/batching,
  don't "simplify" it back to a single call because it looks unnecessary against a small local test corpus.
- Only PDF uploads are accepted; scanned/non-text PDFs won't extract usable text since there's no OCR step.
  **When sourcing more archive.org texts**: many items expose a scanned "Image Container PDF" as the primary
  download with zero embedded text — always sample-extract a few pages after downloading (a handful of pages
  reading as empty strings is the tell) before trusting a new PDF is ingestible; if it's image-only, check
  that item's `/metadata/<identifier>` API response for an `_text.pdf` ("Additional Text PDF") sibling file
  and use that instead. This happened for 4 of the 10 non-Ramayana texts in this corpus.
- Don't hardcode `http://localhost:8080` for OAuth redirect URIs — they're built with `url_for(_external=True)`,
  which depends on the `changeOrigin: true` Vite proxy setting to resolve to the backend's real address.
- `backend/data/*.pdf` (the indexed texts — Griffith's Ramayana plus the Gita, several Puranas, the
  Upanishads, Ramcharitmanas; see README's "Index PDFs" table for sources) is the real corpus this app ships
  ingested against — gitignored, so a fresh clone needs to re-download and `python ingest.py` before chat has
  anything to retrieve. `SOURCE_DISPLAY_NAMES` in `frontend/src/sourceNames.js` should get a new entry alongside any
  new file added here, or citations show a raw filename instead of a readable title.
