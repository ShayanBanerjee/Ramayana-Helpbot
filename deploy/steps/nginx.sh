# The web server. Its whole configuration comes from templates/, so nothing is edited by hand; the file it replaces is kept.
site=$NGINX/sites-available/grantha
link=$NGINX/sites-enabled/grantha
if sudo test -f "$CERTS/$DOMAIN/fullchain.pem"; then
  kind=https
elif sudo grep -qs 'listen.*443' "$site"; then
  die "The site uses HTTPS now, but there is no certificate in $CERTS/$DOMAIN. Look with: sudo certbot certificates"
else
  kind=http
fi

saved=$BACKUPS/nginx-$(stamp)
mkdir -p "$saved"
for file in "$site" "$NGINX/snippets/grantha-site.conf" "$NGINX/snippets/grantha-headers.conf"; do
  ! sudo test -f "$file" || sudo cat "$file" > "$saved/$(basename "$file")"
done
sudo mkdir -p "$NGINX/snippets"
fill headers.conf   | sudo tee "$NGINX/snippets/grantha-headers.conf" >/dev/null
fill site.conf      | sudo tee "$NGINX/snippets/grantha-site.conf" >/dev/null
fill "nginx-$kind.conf" | sudo tee "$site" >/dev/null
sudo ln -sfn "$site" "$link"
[ ! -L "$NGINX/sites-enabled/default" ] || sudo rm "$NGINX/sites-enabled/default"

if ! sudo nginx -t; then
  for file in snippets/grantha-site.conf snippets/grantha-headers.conf sites-available/grantha; do
    [ ! -f "$saved/$(basename "$file")" ] || sudo tee "$NGINX/$file" < "$saved/$(basename "$file")" >/dev/null
  done
  [ -f "$saved/grantha" ] || sudo rm -f "$link"
  die "nginx refused the new configuration, so the old one was put back. The live site is unaffected."
fi
sudo systemctl reload nginx
rmdir "$saved" 2>/dev/null || echo "The files it replaced are in $saved"
echo "Serving over $kind."
