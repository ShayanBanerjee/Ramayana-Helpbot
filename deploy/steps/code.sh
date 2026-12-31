# The code, from GitHub. The version being replaced is remembered for `rollback`.
if [ ! -d "$APP_DIR/.git" ]; then
  sudo mkdir -p "$APP_DIR"
  sudo chown "$APP_USER:" "$APP_DIR"
  git clone -b "$BRANCH" "$REPO" "$APP_DIR"
fi
cd "$APP_DIR"
changed=$(git status --porcelain --untracked-files=no)
[ -z "$changed" ] || die "Files were edited on the server itself, and an update would overwrite them:
$changed
Look with: cd $APP_DIR && git diff"
git fetch -q origin "$BRANCH"
old=$(git rev-parse HEAD)
new=$(git rev-parse FETCH_HEAD)
if git show-ref -q --verify "refs/heads/$BRANCH"; then
  git merge-base --is-ancestor "$BRANCH" "$new" || die "The server's copy of $BRANCH has commits that GitHub doesn't."
fi
git checkout -q -B "$BRANCH" "$new"
if [ "$old" != "$new" ]; then
  echo "$old" > .git/deploy-previous
  git --no-pager log --oneline "$old..$new" | head -20
fi
echo "Now at $(git log -1 --format='%h %s')"
