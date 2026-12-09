#!/usr/bin/env bash
# Commits what Claude left in the working tree to a factory branch, checks it, and pushes it.
# Claude never commits or pushes: the workflow does, so the branch, the identity, the
# policy check and the credentials are all ours.
#
# Env: BRANCH, BASE, KIND (bump-deps|triage-fix|planned-task), MESSAGE, GH_TOKEN, GITHUB_REPOSITORY
# Writes $RUNNER_TEMP/push-result.env with: pushed, reason, policy_ok, auto_merge.
set -euo pipefail
here="$(dirname "$0")"
# shellcheck source=lib.sh
. "$here/lib.sh"
result="${RUNNER_TEMP:-/tmp}/push-result.env"

finish() { # pushed reason policy_ok auto_merge
  printf 'pushed=%s\nreason=%q\npolicy_ok=%s\nauto_merge=%s\n' "$1" "$2" "${3:-true}" "${4:-false}" > "$result"
  echo "$2"
  exit 0
}

# Stage everything Claude changed, except tool state. node_modules and dist are ignored.
git add -A -- . ':!.claude'
if git diff --cached --quiet; then
  finish false "no changes in the working tree"
fi
git checkout -q -B "$BRANCH"
git commit -q -m "$MESSAGE"

set +e
policy="$(node "$here/policy-check.mjs" --kind "$KIND" --base "origin/${BASE}" --head HEAD)"
set -e
echo "$policy"
policy_ok="$(sed -n 's/^policy_ok=//p' <<< "$policy")"
auto_merge="$(sed -n 's/^auto_merge=//p' <<< "$policy")"
reason="$(sed -n 's/^reason=//p' <<< "$policy")"
if [ "$policy_ok" != "true" ]; then
  finish false "not pushed: ${reason}" false false
fi

if ! run_checks > "${RUNNER_TEMP:-/tmp}/checks.log" 2>&1; then
  tail -n 30 "${RUNNER_TEMP:-/tmp}/checks.log"
  finish false "not pushed: npm ci / npm test / npm run build failed" true false
fi

# The branch is the factory's own. If an earlier run left it behind, replace it,
# but only if it still points where we just saw it.
tip="$(gitx ls-remote "$repo_url" "refs/heads/${BRANCH}" | cut -f1)"
gitx push --force-with-lease="refs/heads/${BRANCH}:${tip}" "$repo_url" "HEAD:refs/heads/${BRANCH}"
dispatch_ci "$BRANCH"
finish true "pushed ${BRANCH} at $(git rev-parse --short HEAD): ${reason}" true "$auto_merge"
