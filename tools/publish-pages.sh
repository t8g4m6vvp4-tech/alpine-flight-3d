#!/bin/sh
# Publie dist/ sur la branche gh-pages (un seul commit, historique remplacé).
set -e
cd "$(dirname "$0")/.."
URL=$(git remote get-url origin); REV=$(git rev-parse --short HEAD)
T=$(mktemp -d); cp -r dist/. "$T"; touch "$T/.nojekyll"
cd "$T"; git init -q -b gh-pages; git config user.name Claude; git config user.email noreply@anthropic.com
git add -A; git commit -qm "Publication $REV"; git push -f "$URL" gh-pages
