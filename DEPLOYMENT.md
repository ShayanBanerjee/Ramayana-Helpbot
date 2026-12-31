# Deploying Grantha

One command from your own computer does the work: `deploy/deploy.sh`. The server needs Ubuntu 22.04 or newer and 8 GB of
memory (a Hostinger KVM 2 is enough). nginx serves the built pages and passes `/api/` to gunicorn, which runs one worker with many
threads, so that the models are loaded once.

| Command | What it does |
|---|---|
| `deploy/deploy.sh` | backs up, then puts the pushed branch on the server and checks that it answers |
| `deploy/deploy.sh release` | the same, and uploads this computer's search index if the server's is different |
| `deploy/deploy.sh setup` | the first time: everything from packages to HTTPS |
| `deploy/deploy.sh library` | uploads this computer's search index and switches to it |
| `deploy/deploy.sh settings` | edits `backend/.env` on the server, then restarts |
| `deploy/deploy.sh backup` | backs up accounts and chats, and copies the backup here |
| `deploy/deploy.sh rollback` | goes back to the version before the last update |
| `deploy/deploy.sh status`, `logs` | is it running, and what is it saying |
| `deploy/deploy.sh run STEP…` | only the steps you name |

Each step is a short file in `deploy/steps/`, and can be repeated safely. A step that fails stops the run, and the message says what to do.
nginx and the service come from `deploy/templates/`: change them there, not on the server, or the next update undoes it.
`deploy/test.sh` tries all of this on a pretend server in about 15 seconds; run it after changing anything in `deploy/`.

## Settings
```bash
cp deploy/config.example.sh deploy/config.sh      # then fill in SERVER, DOMAIN and CERT_EMAIL
```
`config.sh` is never committed. It holds no secrets: keys and passwords live only in `backend/.env` on the server. For a second
server, make another file and run `CONFIG=deploy/config.staging.sh deploy/deploy.sh`.

## The first time
1. **Server:** create it with Ubuntu and no control panel, and add your SSH key for `root`.
2. **Domain:** point the `A` records of both `@` and `www` at the server's address, and delete any "parked" records. Wait until
   `dig +short yourdomain.com` shows the address.
3. **Library:** the books and the search index aren't in git. Have `backend/chroma_store/` on this computer (`cd backend && python ingest.py`).
4. ```bash
   deploy/deploy.sh user      # as root: makes the user the site runs as, and asks for a password
   deploy/deploy.sh setup     # asks for that password, the OpenAI key, and the superuser's email and password
   ```
5. Set a **monthly spend limit** in OpenAI's own dashboard.
6. Open the site, ask "Who is Hanuman?", sign up and reload: the conversation should be under "Recent".

## Updating
Push to the branch named in `config.sh`, then run `deploy/deploy.sh`. The site is away for as long as the models take to load, usually
under a minute or two. New database columns are added at the first start.

`rollback` changes only the code. Accounts and chats stay as they are, because older versions ignore newer columns. To put a
backup back: stop the service, copy the file over `backend/instance/ramayana_helpbot.db`, delete the `-wal` and `-shm` files beside it, start the service.

## Moving the first live server to this script
The site that went live in November 2026 was set up by hand. Once:
```bash
deploy/deploy.sh release
```
It asks for the server password, for a superuser's email and password, and whether to change to the newer model. nginx comes from the templates, and
certbot's edited file is kept in `~/grantha-backups`. The index is replaced because the old one contained a private document.
Readers have to sign in once more. When the site works, delete `backend/chroma_store_old` on the server. Old `.tgz` backups and Hostinger snapshots
from before this may hold the private document too: take a new snapshot, then delete them.

## Backups
Every update makes one first, and the newest 10 stay on the server in `~/grantha-backups`. That doesn't survive losing the server, so run
`deploy/deploy.sh backup` now and then, or turn on Hostinger's snapshots. The dashboard's Database page can make and download them too.

## Google, Facebook and admins
Dashboard, Connections shows what is missing and the addresses to register. Put the values in with `deploy/deploy.sh settings`.
- **Google:** in the Google Auth Platform, fill in Branding (home page `https://askgrantha.com`, privacy policy
  `https://askgrantha.com/privacy.html`), create a Web client with redirect URI
  `https://askgrantha.com/api/auth/google/callback`, and set the audience to "In production". Only name, email and picture are asked for.
- **Facebook:** create an app with Facebook Login. Valid OAuth redirect URI `https://askgrantha.com/api/auth/facebook/callback`, privacy policy
  as above, data deletion request URL `https://askgrantha.com/api/auth/facebook/deletion`, then switch the app to Live.
- **Admins:** Dashboard, Admins gives an account chosen powers. An address in `ADMIN_EMAILS` has all of an admin's powers, but is not a superuser.
- **Another superuser:** `python scripts/create_superuser.py --email you@example.com` in `backend/` on the server (`--revoke` takes it away).

## Selling Pro
1. Make a Razorpay account and finish their verification. Stay in **Test mode** for steps 2 to 5.
2. Subscriptions, Plans: monthly, ₹299 (the amount must equal "Pro price" under Dashboard, Controls, or nothing is sold).
3. Webhooks: `https://askgrantha.com/api/billing/webhook`, a long random secret, all `subscription.*` events and `refund.processed`.
4. Put the four `RAZORPAY_` values in with `deploy/deploy.sh settings`.
5. Buy it with one of Razorpay's test cards. The account should turn Pro within a minute, and Finance should show ₹299.
6. Repeat 2 to 4 in Live mode.

**What the finance page assumes.** Change each under Controls once you know better:

| Figure | Default | Where it comes from |
|---|---|---|
| Price | ₹299 with GST | chosen so that the margin holds even in the worst case |
| GST | 18% | set to 0 if you are not registered; ask an accountant |
| Razorpay | 3.6% | 2% + 1% for subscriptions, with GST; their pages disagree about the subscription fee, so check your contract |
| Dollar | ₹92.40 | December 2026 |
| Server | ₹900 a month | a guess: put your real bill in |
| Credit | $0.00075 | until 50 answers have been measured, then the real cost |

With these, one Pro month leaves about 41% of the price after tax if a reader spends every credit, and about 77% if they spend a third.
Model prices are in `backend/src/ledger.py`: compare them with OpenAI's price page before you sell.

## Troubleshooting
- **502 from nginx** → still loading its models, or crashed: `deploy/deploy.sh logs`.
- **`pip`/`uv` build errors or missing wheels** → you are on the wrong Python: `python --version` inside the venv must be 3.11.x.
- **Killed / out-of-memory** → confirm `deploy/templates/grantha.service` still says `--workers 1`, check `free -h`, keep the swap file.
- **Login works then logs out** → `SESSION_COOKIE_SECURE=true` requires HTTPS; confirm certbot finished.
- **OAuth redirect_uri_mismatch** → the registered URI must be exactly `https://askgrantha.com/api/auth/<provider>/callback`.
