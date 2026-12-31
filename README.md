# Grantha

**Ask the Ramayana its hardest questions.** Grantha ([askgrantha.com](https://askgrantha.com)) answers from 26 indexed
volumes: Valmiki, two later Ramayanas, the Gita, the Puranas, the Upanishads and Advaita Vedanta. It shows the page
behind each answer, and checks its own quotations against the text.

It is written for believers and non-believers. Nobody is asked to take anything on faith, and nobody's faith is mocked.

## What's inside

| | |
|---|---|
| **Drishti** | Sixteen points of view. Rama, Sita, Kaikeyi, Vali, Ravana and others each face the charge against them and answer it, and then you can question them. The divine view speaks only from what scripture attributes to God, and says so. |
| **Sabha** | Fourteen specialist guides (dharma, Sita's side, Advaita, science, a devotee, a sceptic and more). Four of them draw: family trees, timelines, routes on the map, and paintings explained. Ask one, a council of three, or the full Sabha of five, all working at the same time while you watch. |
| **Vijnana** | Scripture beside modern research, each finding linked to its source. No "the ancients already knew", no "science has debunked". |
| **Granthalaya** | Illustrated stories and essays: the hard episodes of the epic, the origins of its characters, and tales from the Puranas such as the descent of the Ganga and Bali's three steps of land. |
| **Paintings** | 52 public-domain works, mostly court miniatures of the 17th to 19th centuries. Answers show one when it depicts the scene being told. |
| **Who am I?** | A guided inquiry through the five sheaths of Vedanta. |
| **A shaped answer** | The answer from the books, with two passing thoughts folded away under it: what a scientist might wonder, and where it turns up in life today. Below them, three questions to go on with and every cited page, grouped by book. A line you like can be saved as a picture. |
| **Questions to sit with** | The quiet corner: 18 questions about the self, dreams, other universes and the Nagas, each answered from a page you can look up. |
| **Manuscript mode** | Read the cited passages as palm leaves. |
| **Also** | A shloka library, a map of Rama's road with photographs of 31 real places, a prompt library, and chanting sessions, with three Samaveda recordings. |

Visitors can ask 5 questions without an account. A reload always opens a clean page, with earlier conversations under
"Recent".

## How an answer is made

```mermaid
flowchart LR
    Q[Question] --> L["Listen<br/>safety, topic and context<br/>3 calls in parallel"]
    L -->|small talk or off topic| R[Short reply]
    L -->|one guide or character| S1["Search<br/>BM25 + vectors + key passages"]
    L -->|council or Sabha| P["3 to 5 sub-agents in parallel<br/>each searches and writes"]
    S1 --> K[Rerank] --> W[Write]
    P --> V[Weave the views together]
    W --> C["Check every quotation<br/>against the passages"]
    V --> C
    C --> A[Answer with sources]
```

- **Streaming.** `/api/chat` sends newline-delimited JSON: which sub-agent is doing what, then the words as they are written.
- **Built for many readers at once.** Each answer runs in its own thread. One gate limits questions in progress
  (`CHAT_MAX_CONCURRENT`), another limits calls to the model (`LLM_MAX_CONCURRENCY`). Past the first limit a reader is
  told to try again in a moment. An answer is saved even if its reader closes the page.
- **One process, many threads.** The embedding model, reranker and keyword index take 2 to 3 GB, and all threads share
  one copy. To grow past one machine, move SQLite to PostgreSQL and the model to its own server first.
- **Stack.** Flask, SQLAlchemy, Chroma, sentence-transformers and LangChain; React and Vite; pytest and Vitest.

## Running on your own model

Any server that speaks the OpenAI API works. Set these in `backend/.env`:

| Server | Settings | Best for |
|---|---|---|
| Ollama | `LLM_PROVIDER=ollama` `LLM_MODEL=qwen3.5:9b` | Easiest start, one or two readers |
| LM Studio | `LLM_PROVIDER=lmstudio` `LLM_MODEL=<name shown in the app>` | Trying models in a desktop app |
| llama.cpp | `LLM_PROVIDER=llamacpp` | Several readers on a Mac or a small GPU |
| vLLM | `LLM_PROVIDER=vllm` `LLM_MODEL=<name being served>` | **Many readers**, on an NVIDIA or AMD GPU |

Start the server with parallel slots and enough context. Grantha's prompts run to several thousand tokens, and a server
with a small context may cut off the passages the answer should rest on.

```bash
OLLAMA_NUM_PARALLEL=4 OLLAMA_CONTEXT_LENGTH=16384 ollama serve
llama-server -m model.gguf --port 8081 --parallel 4 -c 65536   # context is shared: 16k for each slot
vllm serve <model> --max-model-len 16384
```

Set `LLM_MAX_CONCURRENCY` to the number of slots. Parallel slots only help if the hardware has power to spare. Measured
with `qwen3.5:9b` in Ollama on an M5 Mac with 16 GB, using 2,400-token prompts and 120-word answers:

| Readers at once | All finished in | Total speed |
|---|---|---|
| 1 | 6 s | 21 tokens/s |
| 4 | 20 s | 24 tokens/s |

A whole answer takes several model calls, so expect longer than that: a character's answer and a council of three, asked
together, took two minutes on this machine. That suits one or two patient readers. A 9B model also makes more mistakes of
fact than the hosted models. For a public site, use a GPU server with vLLM or a hosted model. Only the
Ollama setup has been run end to end; the others use the same interface.

The OpenAI key is never sent to a local server. Unless you set `MODERATION_PROVIDER=openai`, safety checks move to the
local model too, so questions stay on your machine.

---

## 1) Prerequisites
- Python 3.10–3.11 (some ML deps don't yet ship wheels for very new Python releases — 3.11 is the safest bet; on a fresh Ubuntu 26.04 VPS install it with `uv python install 3.11` — see DEPLOYMENT.md)
- Node 18+
- An OpenAI API key, or a local model (see above)
- Optional: a Google Cloud OAuth client and/or a Meta for Developers app, for social login

---

## 2) Backend setup

```bash
cd backend

python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create `.env`:
```bash
cp .env.example .env
```

At minimum, set `OPENAI_API_KEY`, or `LLM_PROVIDER` for a local model. Everything else has a working local default. See `.env.example` for
the full list (embeddings/reranker model, retrieval tuning, accounts/session config, OAuth).

### Dashboard, superuser and admins
There are three ranks. The **superuser** may do everything. An **admin** holds only the powers the superuser ticks under Dashboard, **Admins**:
seeing how the site is doing, reading conversations, looking after readers, leading the front page, adding books, and giving discounts,
each within limits (31 days, 30% off, never a sale for everybody). Money, settings, the database, keys, the diary, exports and deletion stay with the
superuser, who can suspend every admin with one switch. No admin can touch a superuser or another admin. A **reader** has none of this.

A superuser sees **Dashboard** in the sidebar. The overview says the period in one sentence, lists what needs a look, and draws questions, readers,
sessions or new accounts large, against the period before. Below are the quality of answers, busiest hours,
the guides, characters and books in use, answer times, quotation checks, feedback, and guests who became members.
**People** shows guests as one row that opens into addresses, devices and conversations; it gives Pro or a personal
number of credits, makes a one-time password link, signs somebody out, pauses their questions, or closes and deletes an account, one at a
time or many together. **Restrictions** stops an address or network from asking and making accounts; it can still read.
**Tiers** sets questions, advertisements, model, councils and memory for guests, members and Pro, separately or alike.
**Discounts** makes sales, codes and gifts of free days, and shows the margin each would leave. **Workflow**
times each step of an answer and lists what failed. **Finance** adds up income, tax, fees, model and server cost, and
shows the margin on Pro. **Front page** pins what leads the start page and holds the announcement. **Controls** changes prices,
the sponsor's message and the style of answers at once, without a restart. **Database** backs up, checks and tidies it, and shows its
tables read-only. **Connections** says which keys are missing, and **Diary** records every use of these powers.
**Sessions** lists every visit and opens it from the first question to the last, with the reader's feedback beside each
answer. **Spreadsheet** exports it all as CSV.

Name the superuser in `backend/.env`, then log in on the site with the same two values:
```bash
SUPERUSER_EMAIL=you@example.com
SUPERUSER_PASSWORD=at least 12 characters
```
The file is read again whenever it changes, so a new password or address works without a restart and signs out old
sessions. Emptying the address takes the power away. `.env` is never committed and only a hash of the password is stored.
To keep the password out of files altogether, create the account in a terminal instead, which asks for it:
```bash
cd backend && python scripts/create_superuser.py --email you@example.com
```
Readers are told under the question box and on the Contact page that questions are saved and read. When a reader deletes
a conversation it is gone from the dashboard too.

### Adding a photograph of a place
`python scripts/add_place_photo.py --help` takes an openly licensed photograph from Wikimedia Commons, resizes it and
records its author and licence in `frontend/src/placePhotos.json`; the site prints that credit beside the picture. Places
themselves are in `frontend/src/sacredGeography.js`. `scripts/make_map.py` redraws the map from Natural Earth data.

### Adding a painting
`python scripts/add_art.py --help` imports a public-domain work from the Cleveland Museum of Art's open collection,
resizes it and adds it to `frontend/src/art.json`. Its `keys` are the names that make an answer consider it. Rebuild the
frontend and restart the backend afterwards.

### Accounts & sessions
Chatting doesn't require an account — anonymous visitors get a temporary guest session (a cookie) and can
ask up to **5 free questions** (a setting on the dashboard); signing in (email/password or Google/Facebook) at any point carries that
conversation over to the new account. A local SQLite database (`backend/instance/ramayana_helpbot.db` by
default — Flask's standard instance-folder convention) stores users, guest sessions, and chat history,
following normal relational rules (foreign keys, a `CHECK` constraint guaranteeing every message belongs to
exactly one owner — a user or a guest session, never both/neither).

- Set `SECRET_KEY` to something real once this leaves your laptop:
  `python -c "import secrets; print(secrets.token_hex(32))"`
- **Google login:** create an OAuth client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
  (Web application), add `http://localhost:8080/api/auth/google/callback` as an authorized redirect URI,
  and set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- **Facebook login:** create an app at [developers.facebook.com](https://developers.facebook.com/) with the
  Facebook Login product, add `http://localhost:8080/api/auth/facebook/callback` as a valid OAuth redirect URI,
  and set `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET`.
- A provider's button appears only once both of its values are set. Email and password always work.
- **Remember me** keeps a reader signed in for 30 days. **Settings** has their name, password, connected accounts, recent
  sign-ins, a copy of their data, and deletion of the account.

### Plans
Reading is open to everybody. Asking uses credits: 5 questions as a guest, 20 credits a day with a free account, 2,000 a
month with Pro (₹299). A plain answer costs 1, a council 4, the full Sabha 7. Pro readers choose the model, which
multiplies the cost by 1, 3 or 10, and see no advertisements. Failed and reused answers are free. Every number is under
Dashboard, Tiers. Pro is sold through Razorpay once the four `RAZORPAY_` values are set; see DEPLOYMENT.md.

---

## 3) Index PDFs (two ways)

This repo ships pre-configured to ingest **the real Valmiki Ramayana**, plus the connected
texts below, sourced from archive.org. None are committed
to git (like the rest of `backend/data/`), so a fresh clone needs to fetch and ingest them once:

| Text | Translator | Source |
|---|---|---|
| Valmiki Ramayana | Griffith (1870s–89) | [thermyanofvlmkit24869gut](https://archive.org/details/thermyanofvlmkit24869gut) |
| Bhagavad Gita | Telang (1898) | [in.ernet.dli.2015.45144](https://archive.org/details/in.ernet.dli.2015.45144) |
| Vishnu Purana | Dutt (1896) | [vishnu-puran-ed-1](https://archive.org/details/vishnu-puran-ed-1) |
| Srimad Bhagavatam | Dutt (1896) | [in.ernet.dli.2015.272582](https://archive.org/details/in.ernet.dli.2015.272582) |
| Devi Bhagavata Purana | Vijnanananda (1921–23) | [SrimadDeviBhagavatamEnglish](https://archive.org/details/SrimadDeviBhagavatamEnglish) |
| Markandeya Purana | Dutt (1896) | [markandeyapurana021288mbp](https://archive.org/details/markandeyapurana021288mbp) |
| Agni Purana | Dutt (1903) | [in.ernet.dli.2015.279469](https://archive.org/details/in.ernet.dli.2015.279469) |
| Garuda Purana | Dutt (1908) | [garudapuranam00duttgoog](https://archive.org/details/garudapuranam00duttgoog) |
| Ramcharitmanas (Tulsidas) | Growse (1883) | [rmyanatulsids00growgoog](https://archive.org/details/rmyanatulsids00growgoog) |
| The Upanishads, Vol. 1 | Müller (1900, SBE) | [wg901](https://archive.org/details/wg901) |
| Valmiki Ramayana, Uttara Kanda | Dutt | [TheRamayanaUttaraKandam](https://archive.org/details/TheRamayanaUttaraKandam) |
| Adhyatma Ramayana | Baij Nath | [TheAdhyatmaRamayana](https://archive.org/details/TheAdhyatmaRamayana) |
| Uttara Rama Charita (Bhavabhuti) | Belvalkar | [ramaslaterhistor00bhavuoft](https://archive.org/details/ramaslaterhistor00bhavuoft) |
| A Study of the Bhagavata Purana | Sinha | [astudyofthebhaga00sinhuoft](https://archive.org/details/astudyofthebhaga00sinhuoft) |
| The Upanishads, Vol. 2 | Müller | [p2upanishads00mluoft](https://archive.org/details/p2upanishads00mluoft) |
| Vedanta Sutras with Shankara, Parts 1 and 2 | Thibaut | [part 1](https://archive.org/details/vedntasutrastr01bdar), [part 2](https://archive.org/details/vedntasutrastr02bdar) |
| Vivekachudamani | Madhavananda | [vivekachudamanio00sankrich](https://archive.org/details/vivekachudamanio00sankrich) |
| Mandukya Upanishad with Gaudapada | Dvivedi | [mandukyopanisha00agoog](https://archive.org/details/mandukyopanisha00agoog) (text layer rebuilt from the item's OCR) |
| Laghu Yoga Vasishtha | Aiyer | [LaghuYogaVasishtaEnglishTranslation](https://archive.org/details/LaghuYogaVasishtaEnglishTranslation) |
| Jnana Yoga | Vivekananda | [vedntaphilosop00vive](https://archive.org/details/vedntaphilosop00vive) |
| Atma Bodha, with Prabodha Chandrodaya | Taylor | [prabdhachandr00krsnrich](https://archive.org/details/prabdhachandr00krsnrich) |

The library also uses the Rig Veda (Griffith, 2 volumes), the Padma Purana and the Shiva Purana. The last two look like
modern translations whose copyright status has not been confirmed, so they inform answers but the app never displays
their passages. `backend/src/corpus.py` lists which books may be displayed. It also excludes `vishnu_purana_wilson.pdf`,
which turned out to be a missionary compilation and not Wilson's translation.

Several of these archive.org items only expose a scanned "image container" PDF by default — no loader can
extract text from those. Where that's the case, use the `_text.pdf` (OCR'd, text-searchable) variant listed
on the same item's file list instead; a script would need to check each item's `/metadata/<id>` API response
for the exact filename (see `CLAUDE.md`'s note on this if scripting it, since exact filenames vary per item).

### Option A — Drop PDFs into `backend/data/` and run CLI ingestion
```bash
cd backend
source .venv/bin/activate
python ingest.py
```

### Option B — Upload PDFs from the UI
Log in as an admin (`ADMIN_EMAILS` in `.env`), then use the "Upload PDFs" item in the sidebar (or the paperclip icon in the message box).
Calls `POST /api/ingest` (admins only, because every reader can search what is added).

---

## 4) Start backend server
```bash
cd backend
source .venv/bin/activate
python app.py
```

Health check: http://localhost:8080/api/health

---

## 5) Frontend setup
```bash
cd frontend
npm install
npm run dev
```

Open: http://localhost:5173

The Vite dev server proxies `/api/*` to `http://localhost:8080` (with `changeOrigin` so Flask's OAuth
redirect URLs resolve to the backend's own address regardless of which origin the browser is on).

---

## 6) Testing

### Backend
```bash
cd backend
source .venv/bin/activate
python -m pytest                                   # full suite
python -m pytest --cov=src --cov=app                # with coverage
```
All LLM calls, embedding/reranker models, and OAuth network calls are mocked/stubbed — the suite runs
fully offline in a couple of seconds.

### Frontend
```bash
cd frontend
npm test          # run once
npm run test:watch
```

---

## 7) API reference

### Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/signup` | `{ name, email, password, remember? }` |
| POST | `/api/auth/login` | `{ email, password, remember? }` |
| PATCH, DELETE | `/api/auth/me` | change name or look; delete the account (`{ password }` or `{ email }` as proof) |
| POST | `/api/auth/password`, `/logout-everywhere`, `/reset` | change it; end other sessions; use a one-time link |
| GET | `/api/auth/activity`, `/export` | recent sign-ins; everything held about the caller, as a file |
| DELETE | `/api/auth/identities/<provider>` | disconnect Google or Facebook |
| POST | `/api/auth/facebook/deletion` | Facebook's signed deletion request |
| POST | `/api/auth/logout` | requires session |
| GET | `/api/auth/me` | `{ user: null }` if anonymous |
| GET | `/api/auth/google` | redirects to Google consent; `?remember=1`, or `?link=1` to connect it to the open account |
| GET | `/api/auth/facebook` | the same for Facebook |

### Chat
| Method | Path | Notes |
|---|---|---|
| POST | `/api/chat` | `{ question, conversation_id?, agent?, persona?, mode?, stream? }` → `{ message_id, answer, sources, meta, guest }`. `agent` is an id from `src/agents.py`, `persona` one from `src/personas.py`, `mode` is `"council"` or `"sabha"` |
| GET | `/api/chat/conversations` | the caller's 30 most recent conversations, and `guest: {remaining, limit}` |
| GET | `/api/chat/history?conversation=<id>` | one conversation, or everything without the parameter |
| POST | `/api/chat/clear` | `{ conversation_id }` deletes one conversation; an empty body deletes all. Doesn't reset the guest quota |
| POST | `/api/chat/feedback` | `{ message_id, rating: "up" \| "down" \| null, comment? }` on one of your own answers |
| POST | `/api/ingest` | **admins only.** multipart, field `files` (one or many PDFs) |

| GET | `/api/site` | what every page needs: limits, plans, announcement, which providers are on |
| GET | `/api/chat/search?q=`, `/api/chat/saved` | the caller's own messages |
| POST | `/api/chat/save` | `{ message_id, saved }` |

### Plans
| Method | Path | Notes |
|---|---|---|
| GET | `/api/billing` | the plans, and the caller's credits |
| POST | `/api/billing/checkout`, `/cancel` | start (`{ price, code? }`, the price the reader saw) or stop a subscription |
| POST | `/api/billing/code` | `{ code }`: tells what it takes off, or gives its free days |
| POST | `/api/billing/webhook` | Razorpay's signed messages: the only thing that makes somebody Pro |

### Dashboard (each route names the power it needs, in `src/admin.py`; the rest are for superusers)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/live`, `/workflow`, `/finance`, `/connections`, `/events` | one for each page of the dashboard |
| GET, POST | `/api/admin/admins` | who is an admin; `{ email, powers }` changes it, and no powers ends it. Superusers only |
| GET, POST | `/api/admin/settings` | read or change the controls |
| GET, POST, DELETE | `/api/admin/people[/<id>]` | find, change or delete an account |
| GET, POST | `/api/admin/database[/<table>]` | size, backups and rows; `{ task: "backup" \| "check" \| "optimise" }` |
| POST | `/api/admin/people/bulk` | `{ ids, action, days? }` |
| GET | `/api/admin/audience`, `/guests` | who asks, by tier; guests by address |
| GET, DELETE | `/api/admin/guests/<key>` | one address, or what it wrote |
| GET, POST, DELETE | `/api/admin/restrictions[/<id>]` | addresses that may not ask |
| GET, POST | `/api/admin/discounts[/…]` | sales, codes and gifts; `/outlook` gives the margin |
| GET | `/api/admin/stats?days=30` | everything on the overview |
| GET | `/api/admin/sessions?days=&page=&q=&show=` | `show` is `all`, `up`, `down`, `comments` or `distress` |
| GET | `/api/admin/sessions/<id>` | one session's full transcript with feedback |
| GET | `/api/admin/export.csv?days=30` | one row per question |

`/api/chat` returns `403 guest_limit_reached` when a guest has used every question, `429 limit_reached` when an account has no credits left, `403 restricted` when a superuser has paused the
reader or the address, and `503 busy` when full. Requests that change something must come from the site itself (`Origin`), and most routes are rate limited. With `stream: true` it
sends one JSON object per line: `stage`, `agent` and `token` events, then `done` (the whole answer) or `error`.

`sources` entries look like `{ source_file, page, relevance, passage }`. `relevance` is the cross-encoder's 0–1
score ("% match" in the UI); exactly 1 marks a hand-verified passage ("Key passage"). `passage` is the text, or null
for books the app may not display. The chat
routes work for anonymous guests too — see "Accounts & sessions" above.

---

## License
Use as you prefer for your learning and demonstration purposes.
