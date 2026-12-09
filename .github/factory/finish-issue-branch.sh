#!/usr/bin/env bash
# triage / build: check the pushed branch against the policy, open a pull request
# that links the issue, and post Claude's report on the issue.
# Env: BRANCH, BASE, ISSUE, OUTPUT, KIND (triage-fix|planned-task), TASK_ID (build only).
set -euo pipefail
here="$(dirname "$0")"
report="$(bash "$here/json-field.sh" report <<< "${OUTPUT:-}")"
title="$(bash "$here/json-field.sh" pr_title <<< "${OUTPUT:-}")"
[ -n "$report" ] || report="（レポートなし）"

git fetch --no-tags origin "+refs/heads/${BASE}:refs/remotes/origin/${BASE}" "+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}" 2>/dev/null || true
has_changes=false
if git rev-parse -q --verify "refs/remotes/origin/${BRANCH}" >/dev/null &&
   [ -n "$(git diff --name-only "origin/${BASE}...origin/${BRANCH}")" ]; then
  has_changes=true
fi

agent="triage"; [ "$KIND" = "planned-task" ] && agent="build"
pr=""
if [ "$has_changes" = "true" ]; then
  set +e
  policy="$(node "$here/policy-check.mjs" --kind "$KIND" --base "origin/${BASE}" --head "origin/${BRANCH}")"
  set -e
  echo "$policy"
  policy_ok="$(sed -n 's/^policy_ok=//p' <<< "$policy")"
  reason="$(sed -n 's/^reason=//p' <<< "$policy")"
  if [ "$policy_ok" = "true" ]; then
    {
      printf '%s\n' "$report"
      echo
      echo "Refs #${ISSUE}"
      echo
      echo "Policy: ${reason}. マージは人がします。"
      if [ "$KIND" = "planned-task" ]; then
        echo
        echo "<!-- factory-build: issue=#${ISSUE} task=${TASK_ID} -->"
      fi
    } > body.md
    [ -n "$title" ] || title="${agent}: #${ISSUE}"
    TITLE="$title" BODY_FILE=body.md bash "$here/open-pr.sh"
    pr="$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number // empty')"
  else
    report="${report}"$'\n\n'"⚠️ 変更がポリシーで禁止されたパスを含むため、PRは作りませんでした（${reason}）。"
  fi
fi

{
  echo "### 🏭 ${agent}"
  echo
  printf '%s\n' "$report"
  if [ -n "$pr" ]; then echo; echo "PR: #${pr}"; fi
} > comment.md
gh issue comment "$ISSUE" --body-file comment.md
