#!/usr/bin/env bash
# Decides which factory agent, if any, an event starts, and whether the person
# behind the event can push to the repository. Writes `agent` and `number` to
# $GITHUB_OUTPUT. Issue and comment text is only matched, never executed.
set -euo pipefail

ev="${GITHUB_EVENT_NAME}"
action="$(jq -r '.action // ""' "$GITHUB_EVENT_PATH")"
is_pr="$(jq -r 'if .issue.pull_request then "true" else "false" end' "$GITHUB_EVENT_PATH")"
label="$(jq -r '.label.name // ""' "$GITHUB_EVENT_PATH")"
number="$(jq -r '.issue.number // .pull_request.number // ""' "$GITHUB_EVENT_PATH")"
body="$(jq -r '.comment.body // ""' "$GITHUB_EVENT_PATH")"
first_line="$(printf '%s' "$body" | tr -d '\r' | sed -n '1p' | sed 's/[[:space:]]*$//')"
comment_author="$(jq -r '.comment.user.login // ""' "$GITHUB_EVENT_PATH")"
issue_author="$(jq -r '.issue.user.login // ""' "$GITHUB_EVENT_PATH")"

agent=""
who="$GITHUB_ACTOR"

case "$ev" in
  schedule)
    agent="bump-deps"; who=""; number="" ;;
  workflow_dispatch)
    who=""
    input_agent="$(jq -r '.inputs.agent // ""' "$GITHUB_EVENT_PATH")"
    input_number="$(jq -r '.inputs.number // ""' "$GITHUB_EVENT_PATH")"
    if [ "$input_agent" = "review" ] && [[ "$input_number" =~ ^[0-9]+$ ]]; then
      agent="review"; number="$input_number"
    else
      agent="bump-deps"; number=""
    fi ;;
  issues)
    case "$action" in
      opened|reopened)
        agent="triage"
        # An issue that mentions @claude is handled by claude.yml instead.
        issue_text="$(jq -r '(.issue.title // "") + "\n" + (.issue.body // "")' "$GITHUB_EVENT_PATH")"
        case "$issue_text" in *"@claude"*) agent="" ;; esac ;;
      labeled)
        case "$label" in
          "plan: run") agent="plan" ;;
          "plan: approved"|"implement: run") agent="build" ;;
          "bug"|"claude-fix") agent="triage" ;;
        esac ;;
    esac ;;
  issue_comment)
    if [ "$action" = "created" ]; then
      if [ "$is_pr" = "true" ]; then
        case "$first_line" in
          "/review") agent="review" ;;
          "/merge") agent="rebase" ;;
        esac
      else
        [ "$first_line" = "/triage" ] && agent="triage"
      fi
    fi ;;
  pull_request_target)
    case "$action" in
      opened|synchronize|reopened|ready_for_review) agent="review" ;;
      labeled) [ "$label" = "merge: run" ] && agent="rebase" ;;
      closed)
        merged="$(jq -r '.pull_request.merged' "$GITHUB_EVENT_PATH")"
        if [ "$merged" = "true" ]; then
          pr_body="$(jq -r '.pull_request.body // ""' "$GITHUB_EVENT_PATH")"
          marker="$(printf '%s' "$pr_body" | grep -oE 'factory-build: issue=#[0-9]+ task=[A-Za-z0-9_-]+' | head -n1 || true)"
          if [ -n "$marker" ]; then
            agent="build"
            number="$(printf '%s' "$marker" | sed -E 's/.*issue=#([0-9]+).*/\1/')"
            # Only continue a board when the merged pull request came from this repository.
            head_repo="$(jq -r '.pull_request.head.repo.full_name // ""' "$GITHUB_EVENT_PATH")"
            [ "$head_repo" = "$GITHUB_REPOSITORY" ] || agent=""
            who=""
          fi
        fi ;;
    esac ;;
esac

# A /review typed by the factory on its own pull request is how rebase hands over to review.
if [ "$agent" = "review" ] && [ "$ev" = "issue_comment" ] && [ "$comment_author" = "github-actions[bot]" ]; then
  who=""
fi

trusted="true"
if [ -n "$who" ]; then
  trusted="false"
  # author_association of whoever caused the event, where the payload has it.
  assoc=""
  case "$ev" in
    issue_comment) assoc="$(jq -r '.comment.author_association // ""' "$GITHUB_EVENT_PATH")" ;;
    issues) [ "$action" != "labeled" ] && assoc="$(jq -r '.issue.author_association // ""' "$GITHUB_EVENT_PATH")" ;;
    pull_request_target) [ "$action" != "labeled" ] && assoc="$(jq -r '.pull_request.author_association // ""' "$GITHUB_EVENT_PATH")" ;;
  esac
  case "$who" in
    *"[bot]") ;;
    *)
      if [ "$who" = "${GITHUB_REPOSITORY%%/*}" ]; then
        trusted="true"
      else
        case "$assoc" in OWNER|MEMBER|COLLABORATOR) trusted="true" ;; esac
        perm="$(gh api "repos/${GITHUB_REPOSITORY}/collaborators/${who}/permission" --jq '.permission' 2>/dev/null || echo none)"
        case "$perm" in admin|maintain|write) trusted="true" ;; esac
      fi ;;
  esac
fi

# Issues opened by others never start triage; someone who can push asks with /triage or a label.
if [ "$trusted" != "true" ]; then agent=""; fi

{
  echo "agent=${agent}"
  echo "number=${number}"
} >> "${GITHUB_OUTPUT:-/dev/stdout}"
echo "event=${ev} action=${action} actor=${GITHUB_ACTOR} trusted=${trusted} -> agent='${agent}' number=${number}"
