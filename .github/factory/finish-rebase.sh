#!/usr/bin/env bash
# rebase post-step. If Claude was asked to resolve conflicts, stage exactly the files that
# were conflicted (after checking no conflict markers are left), continue the rebase, check
# the result, force-push with lease, and tell the workflow to hand the pull request to review.
# Env: N, HEAD, BASE, OLD, STATUS (clean|conflict|uptodate), GH_TOKEN, GH_REPO, GITHUB_REPOSITORY
set -euo pipefail
here="$(dirname "$0")"
tmp="${RUNNER_TEMP:-/tmp}"
# shellcheck source=lib.sh
. "$here/lib.sh"
export GIT_EDITOR=true

in_rebase() {
  [ -d "$(git rev-parse --git-path rebase-merge)" ] || [ -d "$(git rev-parse --git-path rebase-apply)" ]
}
abort_and_report() {
  git rebase --abort 2>/dev/null || true
  printf '%s\n\n%s\n' "### 🏭 rebase" "$1" | gh pr comment "$N" --body-file -
  echo "handoff=false" >> "$GITHUB_OUTPUT"
  exit 0
}

if [ "$STATUS" = "conflict" ]; then
  in_rebase || abort_and_report "rebase が途中で止まっている状態を確認できなかったので中止しました。"
  conflicted="$tmp/conflicted.txt"

  # Claude's own verdict. Only a strict true lets the rebase continue.
  resolved="$(printf '%s' "${OUTPUT:-}" | jq -r 'if type == "object" and (.resolved | type) == "boolean" then (.resolved | tostring) else "missing" end' 2>/dev/null || echo missing)"
  [ "$resolved" = "true" ] || abort_and_report "Claude が「すべて解消した」と報告しなかったので（resolved=${resolved}）、rebase を中止しました。人が解消してください。"

  # Classify the conflicts from `git status --porcelain` (XY: X = upstream/main side,
  # Y = the pull request commit being replayed), not from missing index stages alone:
  #   UD / DU  one side deleted the file, the other changed or renamed it  -> modify/delete
  #   DD       the original path is gone on both sides; with AU / UA (each side's new
  #            name) it is a rename/rename conflict
  #   AU / UA  a path added by one side only
  # Modify/delete and rename/delete leave no conflict markers, so a marker check cannot
  # tell whether the file was kept or deleted on purpose. Rename/rename needs a choice
  # of name. All of these are left to a person. Content conflicts (UU, AA) go on.
  md=""; rr=""
  while IFS= read -r -d '' entry; do
    xy="${entry:0:2}"
    f="${entry:3}"
    case "$xy" in
      UD|DU) md="${md}${f} " ;;
      DD|AU|UA) rr="${rr}${f} " ;;
    esac
  done < <(git status --porcelain=v1 -z --untracked-files=no)
  [ -z "$md" ] || abort_and_report "片方が削除し、もう片方が変更（またはリネーム）したコンフリクトがあるので rebase を中止しました（マーカーが出ないため自動では判断しません）: ${md}"
  [ -z "$rr" ] || abort_and_report "両側が同じファイルを別々の名前にリネームした（rename/rename）コンフリクトがあるので rebase を中止しました（どちらの名前にするかは人が決めます）: ${rr}"

  # Claude resolves files in the working tree and does not run git. A file is resolved when
  # it has no conflict markers left; only then is it staged, and only the files that conflicted.
  unresolved=""
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    if [ -f "$f" ] && grep -qE '^(<<<<<<<|>>>>>>>) ' "$f"; then unresolved="${unresolved}${f} "; fi
  done < "$conflicted"
  [ -z "$unresolved" ] || abort_and_report "コンフリクトマーカーが残っているので rebase を中止しました: ${unresolved}"

  while IFS= read -r f; do
    [ -n "$f" ] || continue
    git add -A -- "$f"
  done < "$conflicted"

  [ -z "$(git diff --name-only --diff-filter=U)" ] || abort_and_report "まだ未解決のコンフリクトがあるので rebase を中止しました。"
  stray="$(git diff --name-only; git ls-files --others --exclude-standard)"
  [ -z "$stray" ] || abort_and_report "コンフリクトしていないファイルが変更されているので rebase を中止しました: ${stray//$'\n'/ }"

  git rebase --continue >/dev/null 2>&1 || true
  if in_rebase; then
    abort_and_report "次のコミットでもコンフリクトしたので rebase を中止しました。人が解消してください。"
  fi
fi

# The rebased branch must not touch paths the pull request did not touch before,
# and nothing under protected paths.
before="$(git diff --name-only "$(git merge-base "$OLD" "origin/${BASE}")" "$OLD" | sort -u)"
after="$(git diff --name-only "origin/${BASE}" HEAD | sort -u)"
extra="$(comm -13 <(printf '%s\n' "$before") <(printf '%s\n' "$after") | sed '/^$/d')"
[ -z "$extra" ] || abort_and_report "rebase 後に、元のPRが触っていないファイルが変わっています: ${extra//$'\n'/, }"

run_checks >"$tmp/checks.log" 2>&1 ||
  abort_and_report "rebase 後に \`npm test\` か \`npm run build\` が失敗したので push しませんでした。"

if [ "$STATUS" != "uptodate" ]; then
  gitx push --force-with-lease="refs/heads/${HEAD}:${OLD}" "$repo_url" "HEAD:refs/heads/${HEAD}"
  dispatch_ci "$HEAD"
fi
{
  echo "### 🏭 rebase"
  echo
  if [ "$STATUS" = "uptodate" ]; then echo "\`${BASE}\` に対して最新です。"; else echo "\`${BASE}\` の先頭に rebase して push しました。"; fi
  echo
  echo "review に渡します。"
} > "$tmp/c.md"
gh pr comment "$N" --body-file "$tmp/c.md"
echo "handoff=true" >> "$GITHUB_OUTPUT"
