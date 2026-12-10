#!/usr/bin/env bash
# fix round, push job: apply the work job's patch on the pull request head it started
# from, check the policy on the whole pull request, commit, push as a fast-forward from
# that head, record the result on the pull request, and ask review to look again.
# Runs no code from the pull request (the work job already ran npm test and npm run build).
# Env: N, HEAD_BRANCH, BASE, START, ROUND, CAP, STATUS, PATCH, REPORT,
#      GH_TOKEN, GH_REPO, GITHUB_REPOSITORY
set -euo pipefail
here="$(dirname "$0")"
tmp="${RUNNER_TEMP:-/tmp}"
report="${REPORT:-}"
[ -n "$report" ] || report="（レポートなし）"
pushed=false
case "${STATUS:-}" in
  ok)
    git checkout -q -B "$HEAD_BRANCH" "$START"
    if ! printf '%s' "$PATCH" | base64 -d | gunzip > "$tmp/fix.patch" || ! git apply --index --binary "$tmp/fix.patch"; then
      reason="the patch did not apply on ${START:0:7}"
    else
      BRANCH="$HEAD_BRANCH" KIND=planned-task EXPECT_TIP="$START" SKIP_CHECKS=1 \
        MESSAGE="fix: #${N} round ${ROUND}" bash "$here/commit-and-push.sh"
      # shellcheck disable=SC1091
      . "$tmp/push-result.env"
    fi ;;
  agent_failed) reason="the agent did not finish the round" ;;
  no_changes) reason="the agent changed nothing" ;;
  checks_failed) reason="npm ci / npm test / npm run build failed after the agent's change" ;;
  too_big) reason="the change is too large to hand over" ;;
  *) reason="the work job did not finish (status '${STATUS:-}')" ;;
esac

{
  echo "### 🏭 fix（自動 ${ROUND}/${CAP} 回目の結果）"
  echo
  printf '%s\n' "$report"
  echo
  if [ "$pushed" = "true" ]; then
    echo "${HEAD_BRANCH} に push しました（${reason}）。CI と review をもう一度動かします。"
  else
    echo "⚠️ push しませんでした（${reason}）。人が見てください。"
  fi
} > "$tmp/fix-comment.md"
gh pr comment "$N" --body-file "$tmp/fix-comment.md"

if [ "$pushed" = "true" ]; then
  gh workflow run factory.yml --ref "$BASE" -f agent=review -f number="$N" ||
    echo "could not start review (the job needs actions: write)"
fi
