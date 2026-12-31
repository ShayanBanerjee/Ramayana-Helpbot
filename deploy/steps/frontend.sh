# Built beside the live site and swapped in, so visitors never see half of it.
cd "$FRONTEND"
npm ci --no-audit --no-fund --loglevel=error
rm -rf dist.new
npx vite build --outDir dist.new --logLevel warn
[ -s dist.new/index.html ] || die "The build produced no page."
# A page that is open right now may still ask for the old files. Keep those for a month.
if [ -d dist/assets ]; then
  find dist/assets -type f -mtime -30 -exec sh -c 'for f; do [ -e "dist.new/assets/${f##*/}" ] || cp -p "$f" dist.new/assets/; done' _ {} +
fi
rm -rf dist.old
[ ! -d dist ] || mv dist dist.old
mv dist.new dist
rm -rf dist.old
echo "Built, $(du -sh dist | cut -f1)."
