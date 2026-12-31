# Waits for the models to load, then asks the site itself.
printf 'Starting'
for _ in $(seq "${CHECK_TRIES:-100}"); do
  curl -fs -m 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null && up=1 && break
  printf .
  sleep 3
done
echo
if [ -z "${up:-}" ]; then
  sudo journalctl -u grantha -n 25 --no-pager || true
  die "The backend didn't start. The lines above say why. To go back: deploy/deploy.sh rollback"
fi
if sudo test -f "$CERTS/$DOMAIN/fullchain.pem"; then
  # --resolve: ask this machine, whatever DNS says.
  for path in / /api/health /privacy.html; do
    curl -fsS -m 15 -o /dev/null --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN$path" || die "https://$DOMAIN$path doesn't answer."
  done
  say "https://$DOMAIN is up, at $(git -C "$APP_DIR" log -1 --format='%h %s')"
else
  warn "The backend is up, but the site has no certificate yet. Run: deploy/deploy.sh run https check"
fi
