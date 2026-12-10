#!/usr/bin/env bash
# fix round post-step: commit what Claude changed on top of the pull request head,
# check it (policy on the whole pull request, npm test, npm run build), push it as a
# fast-forward from the head the round started from, record the round on the pull
# request, and ask review to look again.
# Runs from a copy of .github/factory taken from the default branch, never from the
# pull request's own scripts.
# Env: N, HEAD_BRANCH, BASE, START, ROUND, CAP, OUTPUT, GH_TOKEN, GH_REPO, GITHUB_REPOSITORY
set -euo pipefail
here="$(dirname "$0")"
tmp="${RUNNER_TEMP:-/tmp}"
report="$(bash "$here/json-field.sh" report <<< "${OUTPUT:-}")"
[ -n "$report" ] || report="（レポートなし）"

pushed=false
if [ "$(git rev-parse HEAD)" != "$START" ]; then
  reason="the working copy is no longer at the pull request head the round started from"
else
  BRANCH="$HEAD_BRANCH" KIND=planned-task EXPECT_TIP="$START" \
    MESSAGE="fix: #${N} round ${ROUND}" bash "$here/commit-and-push.sh"
  # shellcheck disable=SC1091
  . "$tmp/push-result.env"
fi

{
  echo "### 🏭 fix（自動 ${ROUND}/${CAP} 回目）"
  echo
  printf '%s\n' "$report"
  echo
  if [ "$pushed" = "true" ]; then
    echo "${HEAD_BRANCH} に push しました（${reason}）。review をもう一度動かします。"
  else
    echo "⚠️ push しませんでした（${reason}）。人が見てください。"
  fi
  echo
  echo "<!-- factory-fix-round: ${ROUND} -->"
} > "$tmp/fix-comment.md"
gh pr comment "$N" --body-file "$tmp/fix-comment.md"

if [ "$pushed" = "true" ]; then
  gh workflow run factory.yml --ref "$BASE" -f agent=review -f number="$N" ||
    echo "could not start review (the job needs actions: write)"
fi
