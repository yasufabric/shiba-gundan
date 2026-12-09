#!/usr/bin/env bash
# triage / build post-step: commit what Claude changed, check it, push it, open a pull request
# that references the issue, and post Claude's report on the issue.
# Env: BRANCH, BASE, ISSUE, OUTPUT, KIND (triage-fix|planned-task), TASK_ID (build only),
#      GH_TOKEN, GH_REPO, GITHUB_REPOSITORY
set -euo pipefail
here="$(dirname "$0")"
tmp="${RUNNER_TEMP:-/tmp}"
report="$(bash "$here/json-field.sh" report <<< "${OUTPUT:-}")"
title="$(bash "$here/json-field.sh" pr_title <<< "${OUTPUT:-}")"
[ -n "$report" ] || report="（レポートなし）"
agent="triage"; [ "$KIND" = "planned-task" ] && agent="build"
[ -n "$title" ] || title="${agent}: #${ISSUE}"

MESSAGE="${agent}: #${ISSUE}" bash "$here/commit-and-push.sh"
# shellcheck disable=SC1091
. "$tmp/push-result.env"

pr=""
note=""
if [ "$pushed" = "true" ]; then
  {
    printf '%s\n' "$report"
    echo
    echo "Refs #${ISSUE}"
    echo
    echo "Policy: ${reason}。マージは人がします。"
    if [ "$KIND" = "planned-task" ]; then
      echo
      echo "<!-- factory-build: issue=#${ISSUE} task=${TASK_ID} -->"
    fi
  } > "$tmp/body.md"
  TITLE="$title" BODY_FILE="$tmp/body.md" bash "$here/open-pr.sh"
  # shellcheck disable=SC1091
  . "$tmp/open-pr.env"
  if [ -z "$pr" ]; then
    note="PR は作れませんでした（Settings → Actions → General → 「Allow GitHub Actions to create and approve pull requests」が必要です）。ブランチ \`${BRANCH}\` は push 済みです。作成: ${compare_url}"
  fi
elif [ "$reason" != "no changes in the working tree" ]; then
  note="⚠️ 変更はありましたが、PR は作りませんでした（${reason}）。"
fi

{
  echo "### 🏭 ${agent}"
  echo
  printf '%s\n' "$report"
  if [ -n "$pr" ]; then echo; echo "PR: #${pr}"; fi
  if [ -n "$note" ]; then echo; printf '%s\n' "$note"; fi
} > "$tmp/comment.md"
gh issue comment "$ISSUE" --body-file "$tmp/comment.md"
