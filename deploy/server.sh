#!/usr/bin/env bash
# Runs on the server. deploy.sh sends it there with the names of the steps, each a file in steps/.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/lib.sh"
. "$HERE/config.sh"
check_config
[ "$(id -u)" != 0 ] || die "Run this as the site's own user, not as root."

APP_USER=$(id -un)
BACKEND=$APP_DIR/backend
FRONTEND=$APP_DIR/frontend
PYTHON=$BACKEND/.venv/bin/python
BACKUPS=$HOME/grantha-backups
NGINX=${NGINX:-/etc/nginx}
CERTS=${CERTS:-/etc/letsencrypt/live}
SYSTEMD=${SYSTEMD:-/etc/systemd/system}
export PATH="$HOME/.local/bin:$PATH"

exec 9>"$HOME/.grantha-deploy.lock"
flock -n 9 || die "Another deployment is running."
mkdir -p -m 700 "$BACKUPS"
stamp() { date +%Y%m%d-%H%M%S; }

# Fills __NAME__ in a template.
fill() {
  sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__APP_DIR__|$APP_DIR|g" -e "s|__APP_PORT__|$APP_PORT|g" \
      -e "s|__APP_USER__|$APP_USER|g" -e "s|__THREADS__|$THREADS|g" -e "s|__CERTS__|$CERTS|g" "$HERE/templates/$1"
}

for step in "$@"; do
  say "── $step"
  # Not written as `( … ) || die`: bash ignores `set -e` there, and a broken step would carry on.
  set +e
  ( set -e; . "$HERE/steps/$step.sh" )
  failed=$?
  set -e
  [ "$failed" = 0 ] || die "The step \"$step\" failed. Steps after it were not run. Fix the cause and run the same command again: every step can be repeated."
done
