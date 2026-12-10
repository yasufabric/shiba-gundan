#!/usr/bin/env bash
# Opens a pull request for a branch the workflow has just pushed, unless one is already open,
# and asks the factory to review it.
# Env: BRANCH, BASE, TITLE, BODY_FILE, GH_TOKEN, GH_REPO. Writes pr (number or empty) and compare_url
# to $RUNNER_TEMP/open-pr.env.
set -euo pipefail
out="${RUNNER_TEMP:-/tmp}/open-pr.env"
compare_url="https://github.com/${GITHUB_REPOSITORY}/compare/${BASE}...${BRANCH}?expand=1"

existing="$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number // empty')"
if [ -n "$existing" ]; then
  printf 'pr=%s\ncompare_url=%q\n' "$existing" "$compare_url" > "$out"; exit 0
fi

# Creating a pull request with GITHUB_TOKEN needs Settings > Actions > General >
# "Allow GitHub Actions to create and approve pull requests". Without it, fall back to a link.
if url="$(gh pr create --base "$BASE" --head "$BRANCH" --title "$TITLE" --body-file "$BODY_FILE" 2>"${RUNNER_TEMP:-/tmp}/pr-create.err")"; then
  echo "$url"
  pr="${url##*/}"
  printf 'pr=%s\ncompare_url=%q\n' "$pr" "$compare_url" > "$out"
  # A pull request opened with GITHUB_TOKEN does not start pull_request_target workflows,
  # so ask the factory to review it. The review job allows exactly this bot for this dispatch.
  gh workflow run factory.yml --ref "$BASE" -f agent=review -f number="$pr" ||
    echo "could not start review (the job needs actions: write)"
else
  cat "${RUNNER_TEMP:-/tmp}/pr-create.err" >&2
  echo "Could not create the pull request; open it from: ${compare_url}"
  printf 'pr=\ncompare_url=%q\n' "$compare_url" > "$out"
fi
