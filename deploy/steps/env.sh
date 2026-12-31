# backend/.env: fills in what is empty and never changes what is there. Secrets are typed here, on the server, unseen.
ENV_FILE=$BACKEND/.env
fresh=
[ -f "$ENV_FILE" ] || { (umask 077; cp "$BACKEND/.env.example" "$ENV_FILE"); fresh=1; }
chmod 600 "$ENV_FILE"

value() { python3 "$HERE/env.py" "$ENV_FILE" get "$1"; }
put()   { VALUE=$2 python3 "$HERE/env.py" "$ENV_FILE" set "$1"; }
ask() { # name, question; "hidden" as a third word for a secret
  local answer=
  [ -z "$(value "$1")" ] || return 0
  [ -t 0 ] || { warn "$1 is empty in $ENV_FILE"; return 0; }
  if [ "${3:-}" = hidden ]; then read -rsp "$2: " answer; echo; else read -rp "$2: " answer; fi
  [ -z "$answer" ] || put "$1" "$answer"
}

if [ -n "$fresh" ]; then
  # The example's values suit a laptop.
  put SECRET_KEY "$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
  put FRONTEND_URL "https://$DOMAIN"
  put SESSION_COOKIE_SECURE true
  put OPENAI_API_KEY ""
fi
# A site set up before there was a superuser has nobody who can open the whole dashboard.
superusers=$(python3 - "$BACKEND/instance/ramayana_helpbot.db" 2>/dev/null <<'PY' || echo 0
import sqlite3, sys
print(sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True).execute("select count(*) from users where is_superuser").fetchone()[0])
PY
)
if [ "$superusers" = 0 ]; then
  ask SUPERUSER_EMAIL "Email for the superuser (Enter to skip)"
fi
[ -z "$(value SUPERUSER_EMAIL)" ] || ask SUPERUSER_PASSWORD "Password for the superuser, 12 characters or more" hidden
provider=$(value LLM_PROVIDER)
[ "${provider:-openai}" != openai ] || ask OPENAI_API_KEY "OpenAI API key" hidden

# The example's model moves on; a file from an earlier release keeps the old one unless somebody says yes.
model=$(value OPENAI_MODEL)
newer=$(python3 "$HERE/env.py" "$BACKEND/.env.example" get OPENAI_MODEL)
if [ "${provider:-openai}" = openai ] && [ -n "$model" ] && [ "$model" != "$newer" ]; then
  answer=
  [ ! -t 0 ] || read -rp "Answers are written by $model. This release is tuned for $newer. Change to it? [y/N] " answer
  if [[ $answer == [yY]* ]]; then put OPENAI_MODEL "$newer"; else warn "Keeping $model."; fi
fi

case "$(value SECRET_KEY)" in ""|dev-secret-change-me) die "SECRET_KEY in $ENV_FILE is still the example's. The server refuses to start with it." ;; esac
[ "$(value FRONTEND_URL)" = "https://$DOMAIN" ] || warn "FRONTEND_URL in $ENV_FILE isn't https://$DOMAIN, so sign-in will be refused."
[ "$(value SESSION_COOKIE_SECURE)" = true ] || warn "SESSION_COOKIE_SECURE should be true on a site with https."
for name in GOOGLE_CLIENT_ID FACEBOOK_CLIENT_ID RAZORPAY_KEY_ID; do
  [ -n "$(value $name)" ] || echo "Optional and empty: $name"
done
