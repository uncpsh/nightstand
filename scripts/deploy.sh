#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch of this repo's origin (GitHub Pages).
set -euo pipefail
cd "$(dirname "$0")/.."
REMOTE="$(git remote get-url origin)"
npm run build
cd dist
touch .nojekyll
rm -rf .git
git init -q -b gh-pages
git add -A
git -c commit.gpgsign=false commit -q -m "Deploy $(date '+%Y-%m-%d %H:%M')"
git push -f -q "$REMOTE" gh-pages
rm -rf .git
echo "Deployed to gh-pages"
