#!/usr/bin/env bash
# Shared helpers for the factory's post-steps. Source this file; do not run it.
#
# claude-code-action replaces the checkout's git credentials with its own GitHub
# App token and revokes that token when it finishes. So the post-steps never rely
# on the checkout's `origin`. They push and fetch through an explicit URL, with
# the workflow's GITHUB_TOKEN (passed as GH_TOKEN) in an Authorization header.

repo_url="${FACTORY_REPO_URL:-https://github.com/${GITHUB_REPOSITORY}.git}" # FACTORY_REPO_URL is for local tests only

if [ -n "${GH_TOKEN:-}" ]; then
  _basic="$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)"
  echo "::add-mask::${_basic}"
fi

# gitx <git args...>: git with only the workflow token's header for github.com.
# An empty extraheader value resets any header set earlier (checkout's or the action's).
gitx() {
  git -c "http.https://github.com/.extraheader=" \
      -c "http.https://github.com/.extraheader=AUTHORIZATION: basic ${_basic:?GH_TOKEN is not set}" \
      "$@"
}

# The identity the factory commits as.
export GIT_AUTHOR_NAME="github-actions[bot]"
export GIT_AUTHOR_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
export GIT_COMMITTER_NAME="github-actions[bot]"
export GIT_COMMITTER_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"

# checks: run the repository's checks without the workflow token in the environment.
run_checks() {
  env -u GH_TOKEN -u GITHUB_TOKEN npm ci --no-audit --no-fund &&
    env -u GH_TOKEN -u GITHUB_TOKEN npm test &&
    env -u GH_TOKEN -u GITHUB_TOKEN npm run build
}

# dispatch_ci <branch>: a push made with GITHUB_TOKEN does not start workflows, but
# workflow_dispatch is allowed, so run CI on the branch explicitly.
dispatch_ci() {
  gh workflow run ci.yml --ref "$1" || echo "could not start CI for $1 (the job needs actions: write)"
}
