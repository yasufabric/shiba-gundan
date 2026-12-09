#!/usr/bin/env bash
# rebase: continue a rebase that Claude resolved (if any), check the result,
# force-push with lease, and hand the pull request to review with a /review comment.
# Env: N, HEAD, BASE, OLD, STATUS.
set -euo pipefail
here="$(dirname "$0")"
export GIT_EDITOR=true

comment() { gh pr comment "$N" --body-file -; }
abort_and_report() {
  git rebase --abort 2>/dev/null || true
  { echo "### 🏭 rebase"; echo; echo "$1"; } | comment
  echo "handoff=false" >> "$GITHUB_OUTPUT"
  exit 0
}

if [ "$STATUS" = "uptodate" ]; then
  echo "already up to date"
elif [ "$STATUS" = "conflict" ]; then
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    [ -d "$(git rev-parse --git-path rebase-merge)" ] || [ -d "$(git rev-parse --git-path rebase-apply)" ] || break
    if [ -n "$(git diff --name-only --diff-filter=U)" ]; then
      abort_and_report "コンフリクトが解消されていないので rebase を中止しました。人が解消してください。"
    fi
    protected="$(git diff --name-only "origin/${BASE}" | grep -E '^(\.github/|\.agents/|docs/agents/)' || true)"
    if [ -n "$protected" ]; then
      abort_and_report "保護されたパス（.github/ .agents/ docs/agents/）がコンフリクトしているので、rebase を中止しました。"
    fi
    git add -A -- . ':!.github' ':!.agents' ':!docs/agents' || true
    git rebase --continue || true
  done
  if [ -d "$(git rev-parse --git-path rebase-merge)" ] || [ -d "$(git rev-parse --git-path rebase-apply)" ]; then
    abort_and_report "rebase を最後まで進められなかったので中止しました。"
  fi
fi

# The rebased branch must not touch paths the pull request did not touch before.
before="$(git diff --name-only "$(git merge-base "$OLD" "origin/${BASE}")" "$OLD" | sort -u)"
after="$(git diff --name-only "origin/${BASE}" HEAD | sort -u)"
extra="$(comm -13 <(printf '%s\n' "$before") <(printf '%s\n' "$after") | sed '/^$/d')"
if [ -n "$extra" ]; then
  abort_and_report "rebase 後に、元のPRが触っていないファイルが変わっています: ${extra//$'\n'/, }"
fi

if ! npm ci --no-audit --no-fund >/dev/null 2>&1 || ! npm test >/tmp/test.log 2>&1 || ! npm run build >/tmp/build.log 2>&1; then
  abort_and_report "rebase 後に \`npm test\` か \`npm run build\` が失敗したので push しませんでした。"
fi

if [ "$STATUS" != "uptodate" ]; then
  git push --force-with-lease="refs/heads/${HEAD}:${OLD}" origin "HEAD:refs/heads/${HEAD}"
fi
{
  echo "### 🏭 rebase"
  echo
  if [ "$STATUS" = "uptodate" ]; then echo "\`${BASE}\` に対して最新です。"; else echo "\`${BASE}\` の先頭に rebase して push しました。"; fi
  echo
  echo "review に渡します。"
} > c.md
gh pr comment "$N" --body-file c.md
echo "handoff=true" >> "$GITHUB_OUTPUT"
