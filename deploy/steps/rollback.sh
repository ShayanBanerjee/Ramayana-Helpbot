# Back to the version before the last update. Accounts and chats are left alone: old versions ignore newer columns.
cd "$APP_DIR"
[ -s .git/deploy-previous ] || die "No earlier version is recorded."
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "Files were edited on the server itself. Look with: cd $APP_DIR && git diff"
git checkout -q --detach "$(cat .git/deploy-previous)"
echo "Now at $(git log -1 --format='%h %s'). The next update goes forward again."
