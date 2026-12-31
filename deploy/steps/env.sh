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
  ask SUPERUSER_EMAIL "Email for the superuser (Enter to skip)"
  [ -z "$(value SUPERUSER_EMAIL)" ] || ask SUPERUSER_PASSWORD "Password for the superuser, 12 characters or more" hidden
fi
provider=$(value LLM_PROVIDER)
[ "${provider:-openai}" != openai ] || ask OPENAI_API_KEY "OpenAI API key" hidden

case "$(value SECRET_KEY)" in ""|dev-secret-change-me) die "SECRET_KEY in $ENV_FILE is still the example's. The server refuses to start with it." ;; esac
[ "$(value FRONTEND_URL)" = "https://$DOMAIN" ] || warn "FRONTEND_URL in $ENV_FILE isn't https://$DOMAIN, so sign-in will be refused."
[ "$(value SESSION_COOKIE_SECURE)" = true ] || warn "SESSION_COOKIE_SECURE should be true on a site with https."
for name in GOOGLE_CLIENT_ID FACEBOOK_CLIENT_ID RAZORPAY_KEY_ID; do
  [ -n "$(value $name)" ] || echo "Optional and empty: $name"
done
