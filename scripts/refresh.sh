#!/bin/bash
# 새 주 측정이 나왔으면 받아서 페이지를 다시 만들고 배포한다. 같은 주면 아무것도 하지 않는다.
# 필요: 환경 변수 GENRANK_API_KEY, 배포 명령 DEPLOY(예: "npx wrangler pages deploy site --project-name jeopsu-makcha")
set -euo pipefail
cd "$(dirname "$0")/.."
before=$(ls cache/answers-*.json 2>/dev/null | wc -l)
node scripts/fetch.mjs
[ "$(ls cache/answers-*.json | wc -l)" = "$before" ] && exit 0
node scripts/match.mjs
"${PYTHON:-python3}" scripts/assets.py cache/fonts
node scripts/build.mjs
node --test test/*.test.js
git add -A && git commit -qm "$(ls cache/answers-*.json | tail -1 | grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}') 주 새 측정분 반영" && git push -q
$DEPLOY
