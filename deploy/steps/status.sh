echo "Version:  $(git -C "$APP_DIR" log -1 --format='%h %s (%cr)')"
echo "Service:  $(systemctl is-active grantha || true)"
echo "Health:   $(curl -fs -m 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null && echo answering || echo 'NOT answering')"
echo "Backup:   $(ls -t "$BACKUPS"/accounts-*.db 2>/dev/null | head -1 || true)"
df -h "$APP_DIR" | tail -1 | awk '{print "Disk:     " $4 " free"}'
free -h | awk '/^Mem/ {print "Memory:   " $7 " available of " $2}'
