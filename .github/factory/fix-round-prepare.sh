#!/usr/bin/env bash
# Decides whether a fix round runs after a review that requested changes.
# A round runs only on an open, same-repository factory build pull request
# (head branch factory/build-*) against the default branch, at most FIX_ROUND_CAP
# times per pull request. Rounds are counted from the factory's own round comments
# (github-actions[bot] with the factory-fix-round marker), so the count survives reruns.
# Env: N, VERDICT, REVIEWED_SHA, RESULT (the review agent's structured output), DEFAULT_BRANCH,
#      GH_TOKEN, GH_REPO, GITHUB_OUTPUT
# Writes: proceed, number, head, base, head_sha, round, request (multiline).
set -euo pipefail
cap="${FIX_ROUND_CAP:-2}"
out="${GITHUB_OUTPUT:-/dev/stdout}"
stop() { echo "proceed=false" >> "$out"; echo "fix round skipped: $1"; exit 0; }

[ "${VERDICT:-}" = "changes_requested" ] || stop "review verdict is '${VERDICT:-}'"
[[ "${N:-}" =~ ^[0-9]+$ ]] || stop "no pull request number"

pr="$(gh pr view "$N" --json state,isCrossRepository,headRefName,baseRefName,headRefOid)"
state="$(jq -r .state <<< "$pr")"
fork="$(jq -r .isCrossRepository <<< "$pr")"
head="$(jq -r .headRefName <<< "$pr")"
base="$(jq -r .baseRefName <<< "$pr")"
sha="$(jq -r .headRefOid <<< "$pr")"
[ "$state" = "OPEN" ] || stop "pull request is ${state}"
[ "$fork" = "false" ] || stop "pull request comes from a fork"
[ -z "${REVIEWED_SHA:-}" ] || [ "$sha" = "$REVIEWED_SHA" ] || stop "the pull request moved after the review (reviewed ${REVIEWED_SHA:0:7}, now ${sha:0:7})"
[ "$base" = "$DEFAULT_BRANCH" ] || stop "base is ${base}, not ${DEFAULT_BRANCH}"
[[ "$head" =~ ^factory/build-[A-Za-z0-9._-]+$ ]] || stop "head ${head} is not a factory build branch"

pages="$(gh api --paginate "repos/${GH_REPO}/issues/${N}/comments" 2>/dev/null || true)"
done_rounds=0
if [ -n "$pages" ]; then
  done_rounds="$(printf '%s' "$pages" | jq -s '[.[][] | select(.user.login == "github-actions[bot]" and ((.body // "") | contains("<!-- factory-fix-round:")))] | length')"
fi
if [ "$done_rounds" -ge "$cap" ]; then
  printf '%s\n\n%s\n' "### 🏭 fix" "review がまだ変更を求めていますが、自動の修正は ${cap} 回までなので止めました。人が直してください。" |
    gh pr comment "$N" --body-file -
  stop "cap of ${cap} rounds reached"
fi

summary="$(jq -r 'if type == "object" and (.report | type) == "string" then .report else "" end' <<< "${RESULT:-{\}}" 2>/dev/null || true)"
findings="$(jq -r 'if type == "object" and (.findings | type) == "array" then (.findings[] | select(type == "string") | "- " + .) else empty end' <<< "${RESULT:-{\}}" 2>/dev/null || true)"
[ -n "$summary$findings" ] || stop "the review recorded no summary or findings"

round=$((done_rounds + 1))
# Claim the round before any work, so a second review of the same commit (serialized by
# the job's concurrency group) counts it and cannot run the same round again.
printf '%s\n\n%s\n\n%s\n' "### 🏭 fix（自動 ${round}/${cap} 回目）" \
  "review の指摘を受けて修正ラウンドを始めます。" "<!-- factory-fix-round: ${round} -->" |
  gh pr comment "$N" --body-file -

delim="FACTORY_EOF_$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')"
{
  echo "proceed=true"
  echo "number=${N}"
  echo "head=${head}"
  echo "base=${base}"
  echo "head_sha=${sha}"
  echo "round=${round}"
  echo "request<<${delim}"
  echo "Review summary:"
  printf '%s\n' "$summary"
  echo
  echo "Blocking findings:"
  printf '%s\n' "${findings:-(none listed; use the summary)}"
  echo "${delim}"
} >> "$out"
