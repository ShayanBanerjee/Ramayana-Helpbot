#!/usr/bin/env bash
# Everything needed to put Grantha on a server and keep it up to date, from your own computer.
set -euo pipefail

usage() {
  cat <<'TEXT'
Usage: deploy/deploy.sh [command]

  update      put the pushed branch on the server (the default)
  release     update, and bring the search index along if the server's is different
  setup       the first time: packages, code, settings, search index, service, nginx, HTTPS
  library     upload this computer's search index and switch to it
  settings    edit backend/.env on the server, then restart
  backup      back up accounts and chats, and copy the backup here
  rollback    go back to the version before the last update
  status      is it running, and which version
  logs        follow the server's log
  user        before setup, as root: make the user named in SERVER
  run STEP…   only these steps:  system code env backend library frontend service nginx https check backup

Settings are in deploy/config.sh. For a second server: CONFIG=deploy/config.staging.sh deploy/deploy.sh
TEXT
}

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$HERE")
CONFIG=${CONFIG:-$HERE/config.sh}
. "$HERE/lib.sh"

case "${1:-update}" in -h|--help|help) usage; exit ;; esac
[ -f "$CONFIG" ] || die "There is no $CONFIG yet. Copy deploy/config.example.sh to it and fill in the first lines."
. "$CONFIG"
check_config

# One connection for the whole run, so a key's passphrase is asked for once.
SSH=(ssh -o ControlMaster=auto -o ControlPath=/tmp/grantha-%C -o ControlPersist=120
     -o ServerAliveInterval=20 -o ServerAliveCountMax=6)   # a question left waiting must not lose the connection

# Runs steps on the server. This folder is sent along, so the steps and templates always match this copy.
remote() {
  tar_dir "$HERE" | "${SSH[@]}" "$SERVER" 'rm -rf ~/.grantha-deploy && mkdir -m 700 ~/.grantha-deploy && tar xf - -C ~/.grantha-deploy'
  "${SSH[@]}" "$SERVER" 'cat > ~/.grantha-deploy/config.sh' < "$CONFIG"
  "${SSH[@]}" -t "$SERVER" "EXPECT_PASSAGES=${EXPECT_PASSAGES:-} bash ~/.grantha-deploy/server.sh $*"
}

# The server takes its code from GitHub, so work that isn't pushed would silently be missing.
check_pushed() {
  git -C "$ROOT" fetch -q origin "$BRANCH" || die "Could not reach GitHub."
  local ahead
  ahead=$(git -C "$ROOT" rev-list --count "origin/$BRANCH..HEAD")
  [ "$ahead" = 0 ] || die "$ahead commit(s) here are not on origin/$BRANCH yet. Push first."
  [ -z "$(git -C "$ROOT" status --porcelain)" ] || warn "You have uncommitted changes. They won't be part of this update."
}

upload_library() {
  local store="$ROOT/backend/chroma_store"
  [ -f "$store/chroma.sqlite3" ] || die "There is no search index in backend/chroma_store. Run: cd backend && python ingest.py"
  EXPECT_PASSAGES=$(count_passages "$store")
  say "Uploading the search index, $EXPECT_PASSAGES passages"
  "${SSH[@]}" "$SERVER" "mkdir -p '$APP_DIR/backend/chroma_store_new'"
  rsync -az --partial --delete -e "${SSH[*]}" "$store/" "$SERVER:$APP_DIR/backend/chroma_store_new/"
}

# Whether the server's index is another than this computer's, by the number of passages.
library_differs() {
  local here there
  here=$(count_passages "$ROOT/backend/chroma_store")
  there=$("${SSH[@]}" "$SERVER" "python3 -c 'import sqlite3, sys; print(sqlite3.connect(\"file:\" + sys.argv[1] + \"?mode=ro\", uri=True).execute(\"select count(*) from embeddings\").fetchone()[0])' '$APP_DIR/backend/chroma_store/chroma.sqlite3'" 2>/dev/null) || there=0
  echo "Passages here: $here, on the server: $there"
  [ "$here" != "$there" ]
}

# The library step keeps the index it replaces, once. An older one has to go first, and only with a yes.
clear_old_library() {
  "${SSH[@]}" "$SERVER" "test -e '$APP_DIR/backend/chroma_store_old'" || return 0
  local answer=
  [ ! -t 0 ] || read -rp "The server still keeps the index from before the last library change. Delete that old copy? [y/N] " answer
  [[ $answer == [yY]* ]] || die "Nothing was changed. The old copy is $APP_DIR/backend/chroma_store_old on the server."
  "${SSH[@]}" "$SERVER" "rm -rf '$APP_DIR/backend/chroma_store_old'"
}

command=${1:-update}
[ $# -eq 0 ] || shift
case "$command" in
  update)   check_pushed; remote backup code env backend frontend service nginx check ;;
  release)
    check_pushed
    "${SSH[@]}" "$SERVER" true || die "Could not sign in to $SERVER."
    if library_differs; then
      clear_old_library
      upload_library
      remote backup code env backend frontend library service nginx check
    else
      remote backup code env backend frontend service nginx check
    fi ;;
  setup)    check_pushed; remote system code env backend; upload_library; remote library frontend service nginx https check ;;
  library)  upload_library; remote library service check ;;
  settings) remote settings env service check ;;
  backup)
    remote backup
    mkdir -p -m 700 "$LOCAL_BACKUPS"
    newest=$("${SSH[@]}" "$SERVER" 'ls -t ~/grantha-backups/*.db | head -1')
    rsync -a -e "${SSH[*]}" "$SERVER:$newest" "$LOCAL_BACKUPS/"
    say "Copied to $LOCAL_BACKUPS/$(basename "$newest"). It holds readers' messages: keep it private." ;;
  rollback) remote backup rollback backend frontend service check ;;
  status)   remote status ;;
  logs)     "${SSH[@]}" -t "$SERVER" 'sudo journalctl -u grantha -n 100 -f' ;;
  user)     "${SSH[@]}" -t "root@${SERVER#*@}" "$(new_user_script "${SERVER%@*}")" ;;
  run)
    [ $# -gt 0 ] || die "Name at least one step."
    for step in "$@"; do [ -f "$HERE/steps/$step.sh" ] || die "There is no step called $step."; done
    remote "$@" ;;
  *) usage; exit 1 ;;
esac
