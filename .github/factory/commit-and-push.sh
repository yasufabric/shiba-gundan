#!/usr/bin/env bash
# Commits what Claude left in the working tree to a factory branch, checks it, and pushes it.
# Claude never commits or pushes: the workflow does, so the branch, the identity, the
# policy check and the credentials are all ours.
#
# Env: BRANCH, BASE, KIND (bump-deps|triage-fix|planned-task), MESSAGE, GH_TOKEN, GITHUB_REPOSITORY,
#      EXPECT_TIP (optional: push only if the remote branch is still at this commit),
#      SKIP_CHECKS (optional, 1: do not run npm here)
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

# SKIP_CHECKS=1: the fix round's push job, which must not run the pull request's code;
# its work job ran the same checks on the same change.
if [ "${SKIP_CHECKS:-}" = "1" ]; then
  echo "checks skipped here: they ran in the fix round's work job"
elif ! run_checks > "${RUNNER_TEMP:-/tmp}/checks.log" 2>&1; then
  tail -n 30 "${RUNNER_TEMP:-/tmp}/checks.log"
  finish false "not pushed: npm ci / npm test / npm run build failed" true false
fi

# Never overwrite what is already on the branch. If an earlier run or a person left
# commits there, push only when it is a fast-forward; otherwise stop and say so.
tip="$(gitx ls-remote "$repo_url" "refs/heads/${BRANCH}" | cut -f1)"
# A fix round moves the branch only from the head it started from (EXPECT_TIP).
if [ -n "${EXPECT_TIP:-}" ] && [ "$tip" != "$EXPECT_TIP" ]; then
  finish false "not pushed: ${BRANCH} moved while this run was working (expected ${EXPECT_TIP:0:7}, found ${tip:0:7}). Nothing was overwritten." true false
fi
if [ -n "$tip" ]; then
  git fetch -q --no-tags "$repo_url" "+refs/heads/${BRANCH}:refs/remotes/factory-existing/${BRANCH}"
  if ! git merge-base --is-ancestor "$tip" HEAD; then
    finish false "not pushed: ${BRANCH} already exists and has commits this run does not contain (for example manual fixes). Nothing was overwritten. Review that branch, or delete it and run again." true false
  fi
fi
gitx push --force-with-lease="refs/heads/${BRANCH}:${tip}" "$repo_url" "HEAD:refs/heads/${BRANCH}"
dispatch_ci "$BRANCH"
finish true "pushed ${BRANCH} at $(git rev-parse --short HEAD): ${reason}" true "$auto_merge"
