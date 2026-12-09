#!/usr/bin/env bash
# Opens a pull request for a factory branch if it has new commits and no open pull request.
# Env: BRANCH, BASE, TITLE, BODY_FILE. Writes pr=<number> and created=true|false.
set -euo pipefail
git fetch --no-tags origin "+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}" 2>/dev/null || true
if ! git rev-parse -q --verify "refs/remotes/origin/${BRANCH}" >/dev/null; then
  echo "branch ${BRANCH} does not exist (no commits)"; echo "pr=" >> "$GITHUB_OUTPUT"; exit 0
fi
if [ -z "$(git diff --name-only "origin/${BASE}...origin/${BRANCH}")" ]; then
  echo "branch ${BRANCH} has no changes against ${BASE}"; echo "pr=" >> "$GITHUB_OUTPUT"; exit 0
fi
existing="$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number // empty')"
if [ -n "$existing" ]; then
  echo "pr=${existing}" >> "$GITHUB_OUTPUT"; echo "created=false" >> "$GITHUB_OUTPUT"; exit 0
fi
url="$(gh pr create --base "$BASE" --head "$BRANCH" --title "$TITLE" --body-file "$BODY_FILE")"
echo "$url"
pr="${url##*/}"
created=true
echo "pr=${pr}" >> "$GITHUB_OUTPUT"; echo "created=true" >> "$GITHUB_OUTPUT"

# Review the new pull request. A pull request opened with GITHUB_TOKEN does not
# start pull_request_target workflows, so ask the factory to review it.
if [ "${created:-false}" = "true" ] && [ -n "${pr:-}" ]; then
  gh workflow run factory.yml --ref "$BASE" -f agent=review -f number="$pr" ||
    echo "could not start review (the job needs actions: write)"
fi
