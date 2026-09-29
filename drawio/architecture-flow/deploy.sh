#!/usr/bin/env bash
# index.html 빌드 → zero1ne-26/doc 의 gh-pages 브랜치 flow.html 로 푸시
#   https://zero1ne-26.github.io/doc/flow.html  (Pages 반영 1~2분)
set -euo pipefail
cd "$(dirname "$0")"

REPO="${DEPLOY_REPO:-https://github.com/zero1ne-26/doc.git}"
BRANCH=gh-pages
TARGET=flow.html

[ -d node_modules ] || npm install --silent
npx vite build

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$tmp"
cp index.html "$tmp/$TARGET"

cd "$tmp"
if git diff --quiet -- "$TARGET"; then
  echo "변경 없음 — 배포 생략"
  exit 0
fi
git add "$TARGET"
git commit -q -m "Update system architecture flow ($(date +%F))"
git push -q origin "$BRANCH"
echo "배포 완료 → https://zero1ne-26.github.io/doc/$TARGET"
