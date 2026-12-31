# A certificate from Let's Encrypt. It renews itself afterwards.
if ! sudo test -f "$CERTS/$DOMAIN/fullchain.pem"; then
  [[ ${CERT_EMAIL:-} == *@*.* && $CERT_EMAIL != *example.com ]] || die "Set CERT_EMAIL in the config file."
  sudo certbot certonly --nginx --non-interactive --agree-tos -m "$CERT_EMAIL" --cert-name "$DOMAIN" -d "$DOMAIN" -d "www.$DOMAIN" \
    --deploy-hook 'systemctl reload nginx' ||
    die "No certificate. Both $DOMAIN and www.$DOMAIN must point at this server first; a new DNS record can take hours."
  . "$HERE/steps/nginx.sh"
fi
echo "The certificate is in place."
