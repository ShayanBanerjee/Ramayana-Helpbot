# A copy of accounts and chats, made with SQLite's own backup so it is whole even while the site is writing.
if [ ! -f "$BACKEND/instance/ramayana_helpbot.db" ]; then
  warn "There is no database in $BACKEND/instance yet, so nothing was backed up."
else
  copy=$BACKUPS/accounts-$(stamp).db
  (umask 077; python3 - "$BACKEND/instance/ramayana_helpbot.db" "$copy" <<'PY'
import sqlite3, sys
source, copy = (sqlite3.connect(path) for path in sys.argv[1:])
source.backup(copy)
result = copy.execute("pragma quick_check").fetchone()[0]
if result != "ok":
    sys.exit(f"The backup is damaged: {result}")
PY
  )
  ls -t "$BACKUPS"/accounts-*.db | tail -n "+$((KEEP_BACKUPS + 1))" | while read -r old; do rm -- "$old"; done
  echo "Saved $copy"
fi
