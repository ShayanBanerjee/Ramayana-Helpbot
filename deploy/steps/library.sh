# Swaps in the search index that deploy.sh has just uploaded. The old one is kept beside it.
cd "$BACKEND"
[ -f chroma_store_new/chroma.sqlite3 ] || die "No uploaded index was found. Use: deploy/deploy.sh library"
found=$(count_passages chroma_store_new)
[ -z "${EXPECT_PASSAGES:-}" ] || [ "$found" = "$EXPECT_PASSAGES" ] || die "The upload is incomplete: $found of $EXPECT_PASSAGES passages."
[ ! -e chroma_store_old ] || die "An older index is still in $BACKEND/chroma_store_old. If the site has been working without it, delete it: rm -rf $BACKEND/chroma_store_old"
sudo systemctl stop grantha 2>/dev/null || true
[ ! -e chroma_store ] || mv chroma_store chroma_store_old
mv chroma_store_new chroma_store
echo "$found passages in place."
[ ! -e chroma_store_old ] || echo "The old index is in $BACKEND/chroma_store_old. Delete it once the site works. Books added through the site itself are only in that one."
