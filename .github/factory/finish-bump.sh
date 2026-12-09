#!/usr/bin/env bash
# bump-deps post-step: commit what Claude changed, check it against the policy and the
# repository's checks, push it, open a pull request, and enable auto-merge only when the
# policy allows every changed path and the repository has auto-merge enabled.
# Never merges directly.
# Env: BRANCH, BASE, REPORT, GH_TOKEN, GH_REPO, GITHUB_REPOSITORY
set -euo pipefail
here="$(dirname "$0")"
tmp="${RUNNER_TEMP:-/tmp}"
report="$(bash "$here/json-field.sh" report <<< "${REPORT:-}")"
[ -n "$report" ] || report="（レポートなし）"

KIND=bump-deps MESSAGE="chore(deps): weekly dependency bump" bash "$here/commit-and-push.sh"
# shellcheck disable=SC1091
. "$tmp/push-result.env"
if [ "$pushed" != "true" ]; then
  echo "Nothing pushed: $reason"
  case "$reason" in "no changes"*) exit 0 ;; *) exit 1 ;; esac
fi

{
  echo "🏭 **bump-deps**"
  echo
  printf '%s\n' "$report"
  echo
  echo "Policy (\`.agents/policy.json\` on \`${BASE}\`): ${reason}"
} > "$tmp/body.md"

TITLE="chore(deps): weekly dependency bump $(date -u +%G-w%V)" BODY_FILE="$tmp/body.md" bash "$here/open-pr.sh"
# shellcheck disable=SC1091
. "$tmp/open-pr.env"
if [ -z "$pr" ]; then
  echo "No pull request was created; branch ${BRANCH} is pushed. Open it from: ${compare_url}"
  exit 0
fi

if [ "$auto_merge" = "true" ]; then
  allowed="$(gh api "repos/${GITHUB_REPOSITORY}" --jq '.allow_auto_merge')"
  if [ "$allowed" = "true" ]; then
    gh pr merge "$pr" --auto --squash && echo "auto-merge enabled for #${pr}"
  else
    gh pr comment "$pr" --body "auto-merge はリポジトリ設定で無効なので、このPRは開いたままにします。マージは人がしてください。"
  fi
else
  gh pr comment "$pr" --body "ポリシー上、自動マージの対象外です。マージは人がしてください。"
fi
