#!/usr/bin/env bash
# Tries the deployment on a pretend server: a temporary folder, real git, SQLite and rsync, and stand-ins for whatever
# would touch a real machine. It can't show that a real nginx accepts the templates; the nginx step checks that itself.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
export SRV=$T/server LOG=$T/log
export NGINX=$SRV/nginx CERTS=$SRV/certs SYSTEMD=$SRV/systemd CHECK_TRIES=2
mkdir -p "$T/bin" "$SRV" "$NGINX/sites-available" "$NGINX/sites-enabled" "$CERTS" "$SYSTEMD"
touch "$NGINX/sites-enabled/real"; ln -s real "$NGINX/sites-enabled/default"

stub() { printf '#!/bin/bash\n%s\n' "$2" > "$T/bin/$1"; chmod +x "$T/bin/$1"; }
stub sudo      'while [[ $1 == -* || $1 == *=* ]]; do shift; done; exec "$@"'
stub ssh       'while [[ $1 == -* ]]; do [[ $1 == -o ]] && shift; shift; done; shift; HOME=$SRV exec bash -c "$*"'
stub systemctl 'echo "systemctl $*" >> "$LOG"'
stub nginx     '[ ! -e "$SRV/nginx-refuses" ]'
stub certbot   'echo "certbot $*" >> "$LOG"; mkdir -p "$CERTS/grantha.test"; touch "$CERTS/grantha.test/fullchain.pem"'
stub curl      'echo "curl $*" >> "$LOG"; [ ! -e "$SRV/backend-down" ]'
stub npm       '[ ! -e "$SRV/npm-fails" ]'
stub npx       'mkdir -p dist.new/assets; git rev-parse --short HEAD > dist.new/index.html; touch "dist.new/assets/$(git rev-parse --short HEAD).js"'
stub uv        'if [ "$1" = venv ]; then mkdir -p .venv/bin; ln -s "$(command -v python3)" .venv/bin/python; fi'
for name in flock sleep journalctl; do stub "$name" true; done
export PATH=$T/bin:$PATH

# A small stand-in for the repository, with this deploy folder.
W=$T/work
git init -q -b dev "$W"
mkdir -p "$W/backend/chroma_store" "$W/frontend"
cp -R "$ROOT/deploy" "$W/deploy"; rm -f "$W"/deploy/config*.sh
cp "$ROOT/backend/.env.example" "$ROOT/backend/requirements.txt" "$W/backend/"
touch "$W/frontend/package.json"
printf 'backend/chroma_store/\ndeploy/config.sh\n' > "$W/.gitignore"
python3 -c 'import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute("create table embeddings(id)"); d.executemany("insert into embeddings values(?)",[(i,) for i in range(7)]); d.commit()' "$W/backend/chroma_store/chroma.sqlite3"
git -C "$W" config user.email test@example.com; git -C "$W" config user.name Test
git -C "$W" add -A; git -C "$W" commit -qm one
git clone -q --bare "$W" "$T/hub.git"; git -C "$W" remote add origin "$T/hub.git"
sed -e 's/^SERVER=.*/SERVER=reader@127.0.0.1/' -e 's/^DOMAIN=.*/DOMAIN=grantha.test/' -e 's/^CERT_EMAIL=.*/CERT_EMAIL=me@grantha.test/' \
    -e "s|^REPO=.*|REPO=$T/hub.git|" -e "s|^APP_DIR=.*|APP_DIR=$SRV/opt/grantha|" -e 's/^KEEP_BACKUPS=.*/KEEP_BACKUPS=2/' \
    -e "s|^LOCAL_BACKUPS=.*|LOCAL_BACKUPS=$T/copies|" "$ROOT/deploy/config.example.sh" > "$W/deploy/config.sh"

A=$SRV/opt/grantha
run()   { "$W/deploy/deploy.sh" "$@" > "$T/out" 2>&1 < /dev/null; }
ok()    { if eval "$2"; then echo "ok    $1"; else echo "FAIL  $1"; tail -15 "$T/out"; exit 1; fi; }
release() { echo "$1" > "$W/frontend/version"; git -C "$W" add -A; git -C "$W" commit -qm "$1"; git -C "$W" push -q origin dev; }

ok "the first steps finish, and say a key is missing"  'run run code env backend && grep -q "OPENAI_API_KEY is empty" "$T/out"'
ok "the settings file is private, with its own secret" '[ "$(ls -l "$A/backend/.env" | cut -c1-10)" = -rw------- ] && ! grep -q dev-secret "$A/backend/.env" && grep -q "FRONTEND_URL=https://grantha.test" "$A/backend/.env"'
ok "the service won't start without a library"  '! run run service'
ok "the library arrives whole"                  'run library && grep -q "7 passages" "$T/out"'
ok "http first, then a certificate, then https" 'run run frontend service nginx https check && grep -q "certbot certonly" "$LOG" && grep -q "listen 443" "$NGINX/sites-available/grantha"'
ok "nothing is left unfilled in the templates"  '! grep -rn "__" "$NGINX" "$SYSTEMD"'
ok "browsers are told to check for a new page"  'grep -A4 "location / {" "$NGINX/snippets/grantha-site.conf" | grep -q no-cache'
ok "nginx's own default page is gone"           '[ ! -L "$NGINX/sites-enabled/default" ]'

python3 -c 'import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute("create table t(x)"); d.commit()' "$(mkdir -p "$A/backend/instance"; echo "$A/backend/instance/ramayana_helpbot.db")"
VALUE="a b#c\$d" python3 "$W/deploy/env.py" "$A/backend/.env" set SUPERUSER_PASSWORD
cp "$A/backend/.env" "$T/env"; one=$(cat "$A/frontend/dist/index.html")
release two
ok "an update brings the new version"           'run && [ "$(cat "$A/frontend/dist/index.html")" != "$one" ]'
ok "the settings file is untouched"             'cmp -s "$T/env" "$A/backend/.env" && [ "$(python3 "$W/deploy/env.py" "$A/backend/.env" get SUPERUSER_PASSWORD)" = "a b#c\$d" ]'
ok "pages that are still open keep their files" '[ -f "$A/frontend/dist/assets/$one.js" ]'
ok "rollback returns to the first version"      'run rollback && [ "$(cat "$A/frontend/dist/index.html")" = "$one" ]'
release three
ok "and the next update goes forward again"     'run && [ "$(git -C "$A" log -1 --format=%s)" = three ]'

touch "$SRV/npm-fails"; before=$(cat "$A/frontend/dist/index.html"); : > "$LOG"
release four
ok "a failed build stops the run"               '! run && grep -q "\"frontend\" failed" "$T/out"'
ok "and leaves the live site and service alone" '[ "$(cat "$A/frontend/dist/index.html")" = "$before" ] && ! grep -q restart "$LOG"'
rm "$SRV/npm-fails"
touch "$SRV/nginx-refuses"; cp "$NGINX/sites-available/grantha" "$T/site"; echo "# mine" >> "$NGINX/sites-available/grantha"
ok "a refused nginx file is put back"           '! run run nginx && grep -q "# mine" "$NGINX/sites-available/grantha"'
rm "$SRV/nginx-refuses"
mv "$CERTS/grantha.test" "$T/cert"
ok "https is never quietly dropped"             '! run run nginx && grep -q "there is no certificate" "$T/out"'
mv "$T/cert" "$CERTS/grantha.test"
touch "$SRV/backend-down"
ok "a backend that doesn't start is reported"   '! run run check && grep -q "rollback" "$T/out"'
rm "$SRV/backend-down"
echo edited >> "$A/backend/requirements.txt"
ok "edits made on the server are not lost"      '! run && grep -q "edited on the server" "$T/out"'
git -C "$A" checkout -q backend/requirements.txt
git -C "$W" commit -q --allow-empty -m unpushed
ok "unpushed work is noticed"                   '! run && grep -q "Push first" "$T/out"'
git -C "$W" push -q origin dev
ok "a release leaves an index alone that is the same" 'run release && grep -q "Passages here: 7, on the server: 7" "$T/out" && ! grep -q Uploading "$T/out"'
python3 -c 'import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute("insert into embeddings values(8)"); d.commit()' "$W/backend/chroma_store/chroma.sqlite3"
rm -rf "$A/backend/chroma_store_old"
release five
ok "and brings a different one with the code"   'run release && [ "$(git -C "$A" log -1 --format=%s)" = five ] && grep -q "8 passages in place" "$T/out"'
python3 -c 'import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute("insert into embeddings values(9)"); d.commit()' "$W/backend/chroma_store/chroma.sqlite3"
ok "it never deletes an older index unasked"    '! run release && [ -e "$A/backend/chroma_store_old" ] && grep -q "Nothing was changed" "$T/out"'
rm -rf "$A/backend/chroma_store_old"
VALUE=older-model python3 "$W/deploy/env.py" "$A/backend/.env" set OPENAI_MODEL
ok "an older model is pointed out, not changed" 'run run env && grep -q "Keeping older-model" "$T/out" && [ "$(python3 "$W/deploy/env.py" "$A/backend/.env" get OPENAI_MODEL)" = older-model ]'
ok "a second library waits for the first to be cleared" 'run library; ! run library && grep -q chroma_store_old "$T/out"'
sleep 1; for _ in 1 2 3; do run run backup; /bin/sleep 1; done
ok "only the newest backups are kept"           '[ "$(ls "$SRV"/grantha-backups/accounts-*.db | wc -l)" -eq 2 ]'
ok "a backup is copied here"                    'run backup && ls "$T"/copies/accounts-*.db >/dev/null'
sed -i.bak 's/^SERVER=.*/SERVER=root@127.0.0.1/' "$W/deploy/config.sh"
ok "running the site as root is refused"        '! run status'
echo "All of it works on the pretend server."
