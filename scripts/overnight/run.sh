#!/usr/bin/env bash
# Works through open issues one at a time with a coding agent, until none are ready
# or the agent stops (usually a usage limit). Safe to start again at any time:
# a lock stops two copies running, and an unfinished issue is resumed first.
# See docs/agents/overnight-run.md.
#
# Usage: scripts/overnight/run.sh [claude|codex]
# Stop:  touch ~/.vanilla-agents/STOP   (checked before each issue)
set -uo pipefail

AGENT="${1:-claude}"
REPO_DIR="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
REPO="${VANILLA_REPO:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
STATE="${VANILLA_AGENT_STATE:-$HOME/.vanilla-agents}"
# Unfinished tries on one issue before it is skipped. A safety cap, not a tuned value:
# usage-limit stops don't count against it.
MAX_TRIES="${MAX_TRIES:-3}"
# Claude Code permission mode for unattended work: auto has a classifier review each
# action. Override if auto mode isn't available on your plan.
CLAUDE_PERMISSION_MODE="${CLAUDE_PERMISSION_MODE:-auto}"
mkdir -p "$STATE/logs" "$STATE/worktrees"

log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$STATE/run.log"; }

# One copy at a time.
exec 9>"$STATE/run.lock"
if ! flock -n 9; then exit 0; fi
[ -f "$STATE/started" ] || date -u +%FT%TZ >"$STATE/started"

case "$AGENT" in
  claude) command -v claude >/dev/null || { log "claude not found"; exit 1; } ;;
  codex) command -v codex >/dev/null || { log "codex not found"; exit 1; } ;;
  *) echo "usage: $0 [claude|codex]"; exit 1 ;;
esac

run_agent() { # dir prompt logfile
  if [ "$AGENT" = claude ]; then
    (cd "$1" && claude -p "$2" --permission-mode "$CLAUDE_PERMISSION_MODE" --permission-prompts none) >>"$3" 2>&1
  else
    (cd "$1" && codex exec --sandbox workspace-write -c sandbox_workspace_write.network_access=true --approve-for-me "$2") >>"$3" 2>&1
  fi
}

hit_limit() { tail -n 40 "$1" | grep -qiE "usage limit|rate limit|limit reached|limit will reset|quota"; }

reported() { # mode issue: has the agent posted its final comment since this run began?
  local want='startswith("Status: ")'
  [ "$1" = review ] && want='contains("Red team (issue)")'
  gh api "repos/$REPO/issues/$2/comments?since=$(cat "$STATE/started")&per_page=100" \
    --jq "[.[] | select(.body | $want)] | length" 2>/dev/null | grep -qv '^0$'
}

while true; do
  [ -f "$STATE/STOP" ] && { log "STOP file found; stopping"; exit 0; }

  git -C "$REPO_DIR" fetch -q origin

  if [ -f "$STATE/current" ]; then
    read -r MODE ISSUE BASE STACKED <"$STATE/current"
    RESUME=1
  else
    NEXT="$(node "$REPO_DIR/scripts/overnight/next-issue.mjs" "$REPO" "$STATE/skip" "$STATE/reviewed")" || { log "picking an issue failed"; exit 1; }
    [ -n "$NEXT" ] || { log "nothing to build or red-team; waiting"; exit 0; }
    MODE="$(jq -r .mode <<<"$NEXT")"; ISSUE="$(jq -r .issue <<<"$NEXT")"
    BASE="$(jq -r '.base // "main"' <<<"$NEXT")"; STACKED="$(jq -r '.stackedOn // "-"' <<<"$NEXT")"
    echo "$MODE $ISSUE $BASE $STACKED" >"$STATE/current"
    RESUME=0
  fi

  WT="$STATE/worktrees/$MODE-$ISSUE"
  if [ ! -d "$WT" ]; then
    git -C "$REPO_DIR" worktree add -q --detach "$WT" "origin/$BASE" || { log "#$ISSUE: no worktree from $BASE"; echo "$ISSUE" >>"$STATE/skip"; rm -f "$STATE/current"; continue; }
    if [ "$MODE" = build ]; then
      (cd "$WT" && npm ci --silent >/dev/null 2>&1) || log "#$ISSUE: npm ci failed; the agent will see it"
    fi
  fi

  if [ "$MODE" = review ]; then
  PROMPT="You are running unattended; nobody can answer questions. Red-team issue #$ISSUE in $REPO. Don't build it, and don't work on any other issue. Follow 'Red-teaming an issue' in docs/agents/red-team.md, including 'How deep to go': you decide the depth from what is at stake, and do deep research when it matters. You are in a git worktree of main at $WT; don't commit or push anything.
Run scripts/overnight/red-team.sh issue $ISSUE $AGENT for an independent review, then check its findings yourself and add your own research where the stakes call for it. Post one comment on the issue headed 'Red team (issue)' with the table and the depth you chose. For an epic, decision or question, comment only: don't edit its text or dependencies. For gaps that need evidence, open research-needed issues and link them. If nothing is unsupported, add the red-teamed label. Never add AI attribution. Then stop."
  else
  STACK_NOTE="Open the draft PR against main."
  [ "$STACKED" != "-" ] && STACK_NOTE="This issue is stacked: it is blocked by the issue that PR #$STACKED closes. Your branch starts from $BASE. Open the draft PR against $BASE (gh pr create --draft --base $BASE), and make the first line of its body: Stacked on #$STACKED"
  START_NOTE="Start: create your branch with the naming in AGENTS.md, assign the issue to yourself (gh issue edit $ISSUE --add-assignee @me) and comment 'Working on this.'"
  [ "$RESUME" = 1 ] && START_NOTE="You worked on this before and stopped part way. Check git status, your branch, any open PR for #$ISSUE and its comments, and carry on from there."

  PROMPT="You are running unattended; nobody can answer questions. Work issue #$ISSUE in $REPO, and only that issue, following AGENTS.md and docs/agents/issue-loop.md exactly. You are in a git worktree at $WT, detached at origin/$BASE.
$START_NOTE
$STACK_NOTE
Red team, twice. Before planning (step 3): run scripts/overnight/red-team.sh issue $ISSUE $AGENT, post its output on the issue headed 'Red team (issue)', and act on it as docs/agents/red-team.md says; don't build while any row is unsupported. Before marking the PR ready (step 7): run scripts/overnight/red-team.sh pr <your PR number> $AGENT, post its output on the PR unchanged, fix or ticket every finding, and run it again until there are no unsupported rows. After each clean pass, add the red-teamed label (gh issue edit / gh pr edit --add-label red-teamed).
Never merge, never close issues, never add AI attribution. If you are blocked, follow 'When blocked' in AGENTS.md. Finish by posting the report from AGENTS.md on issue #$ISSUE (its first line starts with 'Status: '), then stop."
  fi

  LOG="$STATE/logs/$MODE-$ISSUE.log"
  [ "$RESUME" = 1 ] && log "#$ISSUE: resuming $MODE with $AGENT (base $BASE)" || log "#$ISSUE: starting $MODE with $AGENT (base $BASE)"
  run_agent "$WT" "$PROMPT" "$LOG"
  CODE=$?

  if reported "$MODE" "$ISSUE"; then
    log "#$ISSUE: $MODE finished (exit $CODE)"
    [ "$MODE" = review ] && echo "$ISSUE" >>"$STATE/reviewed"
    rm -f "$STATE/current" "$STATE/tries-$ISSUE"
    git -C "$REPO_DIR" worktree remove --force "$WT" 2>/dev/null
    continue
  fi

  if hit_limit "$LOG"; then
    log "#$ISSUE: stopped at a usage limit; will resume when revived"
    exit 2
  fi

  TRIES=$(( $(cat "$STATE/tries-$ISSUE" 2>/dev/null || echo 0) + 1 ))
  echo "$TRIES" >"$STATE/tries-$ISSUE"
  log "#$ISSUE: ended without a report (exit $CODE, try $TRIES of $MAX_TRIES)"
  if [ "$TRIES" -ge "$MAX_TRIES" ]; then
    log "#$ISSUE: skipping; see $LOG"
    [ "$MODE" = build ] && gh api "repos/$REPO/issues/$ISSUE/comments" -f body="Status: stopped
Done: an unattended run tried this $TRIES times without finishing. Work so far, if any, is on the linked draft PR." >/dev/null 2>&1
    echo "$ISSUE" >>"$STATE/skip"
    rm -f "$STATE/current"
  fi
  [ "$CODE" -ne 0 ] && exit 1
done
