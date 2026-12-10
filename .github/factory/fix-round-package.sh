#!/usr/bin/env bash
# fix round, work job: turn what the agent left in the working tree into a patch on top
# of the pull request head, and run the repository's checks on it. This job has no write
# token; fix-round-push applies the patch on a fresh runner.
# Env: START, CO_OUTCOME, CLAUDE_OUTCOME, OUTPUT, GITHUB_OUTPUT
# Writes: status (ok|agent_failed|no_changes|checks_failed|too_big), patch (base64), report.
set -uo pipefail
here="$(dirname "$0")"
out="${GITHUB_OUTPUT:-/dev/stdout}"
report="$(bash "$here/json-field.sh" report <<< "${OUTPUT:-}")"
[ -n "$report" ] || report="（レポートなし）"
patch=""
if [ "${CO_OUTCOME:-}" != "success" ]; then
  status="agent_failed"; report="PR の head をチェックアウトできませんでした（review のあとに動いた可能性があります）。"
elif [ "$(git rev-parse HEAD)" != "$START" ]; then
  status="agent_failed"; report="作業ツリーが PR の head から動いていました（Claude が commit した可能性があります）。"
elif [ "${CLAUDE_OUTCOME:-}" != "success" ]; then
  # A turn limit or an error mid-edit leaves a half-done change: never push it.
  status="agent_failed"
else
  git add -A -- . ':!.claude'
  if git diff --cached --quiet "$START"; then
    status="no_changes"
  else
    patch="$(git diff --cached --binary "$START" | gzip -9 | base64 -w0)"
    # One environment variable holds at most 128 KiB on Linux (the push job gets it as PATCH).
    if [ "${#patch}" -gt 100000 ]; then
      status="too_big"; patch=""
    elif env -u GH_TOKEN -u GITHUB_TOKEN npm ci --no-audit --no-fund > "${RUNNER_TEMP:-/tmp}/checks.log" 2>&1 &&
         env -u GH_TOKEN -u GITHUB_TOKEN npm test >> "${RUNNER_TEMP:-/tmp}/checks.log" 2>&1 &&
         env -u GH_TOKEN -u GITHUB_TOKEN npm run build >> "${RUNNER_TEMP:-/tmp}/checks.log" 2>&1; then
      status="ok"
    else
      tail -n 40 "${RUNNER_TEMP:-/tmp}/checks.log"
      status="checks_failed"; patch=""
    fi
  fi
fi
delim="FACTORY_EOF_$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')"
{
  echo "status=${status}"
  echo "patch=${patch}"
  echo "report<<${delim}"
  printf '%s\n' "$report"
  echo "${delim}"
} >> "$out"
echo "status=${status}"
