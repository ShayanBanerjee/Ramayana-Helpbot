# The background service that runs the backend, restarted with the new code.
[ -f "$BACKEND/chroma_store/chroma.sqlite3" ] || die "There is no search index on the server yet. Run: deploy/deploy.sh library"
fill grantha.service | sudo tee "$SYSTEMD/grantha.service" >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable -q grantha
sudo systemctl restart grantha
echo "Restarted."
