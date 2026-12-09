#!/usr/bin/env bash
# bump-deps: check the pushed branch against the policy, open a pull request,
# and enable auto-merge only when the policy allows every changed path and the
# repository has auto-merge enabled. Never merges directly.
set -euo pipefail
here="$(dirname "$0")"
report="$(bash "$here/json-field.sh" report <<< "${REPORT:-}")"
[ -n "$report" ] || report="（レポートなし）"

git fetch --no-tags origin "+refs/heads/${BASE}:refs/remotes/origin/${BASE}" "+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}" 2>/dev/null || true
if ! git rev-parse -q --verify "refs/remotes/origin/${BRANCH}" >/dev/null ||
   [ -z "$(git diff --name-only "origin/${BASE}...origin/${BRANCH}")" ]; then
  echo "No dependency changes were pushed."
  exit 0
fi

set +e
policy="$(node "$here/policy-check.mjs" --kind bump-deps --base "origin/${BASE}" --head "origin/${BRANCH}")"
set -e
echo "$policy"
policy_ok="$(sed -n 's/^policy_ok=//p' <<< "$policy")"
auto_merge="$(sed -n 's/^auto_merge=//p' <<< "$policy")"
reason="$(sed -n 's/^reason=//p' <<< "$policy")"

{
  echo "🏭 **bump-deps**"
  echo
  printf '%s\n' "$report"
  echo
  echo "Policy (\`.agents/policy.json\` on \`${BASE}\`): ${reason}"
} > body.md

if [ "$policy_ok" != "true" ]; then
  echo "The branch changes a forbidden path; not opening a pull request."
  exit 1
fi

TITLE="chore(deps): weekly dependency bump $(date -u +%G-w%V)" BODY_FILE=body.md bash "$here/open-pr.sh"
pr="$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number // empty')"
[ -n "$pr" ] || exit 0

if [ "$auto_merge" = "true" ]; then
  allowed="$(gh api "repos/${GITHUB_REPOSITORY}" --jq '.allow_auto_merge')"
  if [ "$allowed" = "true" ]; then
    gh pr merge "$pr" --auto --squash && echo "auto-merge enabled for #${pr}"
  else
    gh pr comment "$pr" --body "auto-merge はリポジトリ設定で無効なので、このPRは開いたままにします。マージは人がしてください。"
  fi
else
  gh pr comment "$pr" --body "ポリシー上、自動マージの対象外です（${reason}）。マージは人がしてください。"
fi
