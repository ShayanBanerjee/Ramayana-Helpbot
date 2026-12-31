# Shared by deploy.sh (your computer) and server.sh (the server).
say()  { printf '\n\033[1;33m%s\033[0m\n' "$*"; }
warn() { printf '\033[33mNote: %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

# These values end up in commands and server files, so only plain ones are let through.
check_config() {
  local name pair
  for name in SERVER DOMAIN REPO BRANCH APP_DIR APP_PORT THREADS PYTHON_VERSION NODE_MAJOR SWAP_GB KEEP_BACKUPS; do
    [ -n "${!name:-}" ] || die "$name is empty in the config file."
    [[ ${!name} =~ ^[A-Za-z0-9@:/._-]+$ ]] || die "$name has a character that isn't allowed: ${!name}"
  done
  for pair in "APP_PORT $APP_PORT" "THREADS $THREADS" "NODE_MAJOR $NODE_MAJOR" "SWAP_GB $SWAP_GB" "KEEP_BACKUPS $KEEP_BACKUPS"; do
    [[ ${pair#* } =~ ^[0-9]+$ ]] || die "${pair% *} must be a whole number."
  done
  [[ $SERVER =~ ^[a-z_][a-z0-9_-]*@[A-Za-z0-9.:-]+$ ]] || die "SERVER should look like grantha@203.0.113.10"
  [[ $SERVER != root@* ]] || die "Don't run the site as root. Use an ordinary user, such as grantha."
  [[ $APP_DIR == /*/* && $APP_DIR != *..* ]] || die "APP_DIR must be a full path such as /opt/grantha."
  [[ $DOMAIN == *.* && $DOMAIN != *example.com && $DOMAIN != *[/:@_]* ]] || die "Set DOMAIN to your own domain, without https://"
  [[ $BRANCH != -* && $REPO != -* ]] || die "BRANCH and REPO can't start with a dash."
}

# Only what the server needs, without macOS's extra files.
tar_dir() { COPYFILE_DISABLE=1 tar --no-xattrs -cf - -C "$1" lib.sh server.sh env.py steps templates; }

count_passages() {
  python3 - "$1/chroma.sqlite3" <<'PY'
import sqlite3, sys
db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
if db.execute("pragma quick_check").fetchone()[0] != "ok":
    sys.exit("The search index is damaged.")
print(db.execute("select count(*) from embeddings").fetchone()[0])
PY
}

new_user_script() {
  cat <<SH
set -e
id '$1' >/dev/null 2>&1 || adduser --disabled-password --gecos '' '$1'
usermod -aG sudo '$1'
install -d -m 700 -o '$1' -g '$1' /home/'$1'/.ssh
[ -s /home/'$1'/.ssh/authorized_keys ] || install -m 600 -o '$1' -g '$1' /root/.ssh/authorized_keys /home/'$1'/.ssh/authorized_keys
echo 'Choose a password for $1. The server asks for it when something needs administrator rights.'
passwd '$1'
SH
}
