#!/usr/bin/env bash
# One agent working tasks for its role, one at a time, until there is nothing for it
# to do or it stops (usually a usage limit). Safe to start again at any time: a lock
# stops two copies of the same agent, and an unfinished task is resumed first.
# Several agents (builders and red teams, Claude Code and Codex, different accounts)
# can run at once; they coordinate through labels and claim comments on GitHub.
# See docs/agents/overnight-run.md.
#
# Usage: scripts/overnight/run.sh <claude|codex> [builder|red-team] [agent-name]
#   The role is builder unless red-team is given.
#   agent-name defaults to <tool>-<role>; give each running agent a different one.
#   Accounts: set CLAUDE_CONFIG_DIR (Claude Code) or CODEX_HOME (Codex) to pick the login.
# Stop:  touch ~/.vanilla-agents/<agent-name>/STOP   (checked before each task)
set -uo pipefail

TOOL="${1:-}"; ROLE="${2:-builder}"
case "$TOOL:$ROLE" in
  claude:builder | claude:red-team | codex:builder | codex:red-team) ;;
  *) echo "usage: $0 <claude|codex> [builder|red-team] [agent-name]"; exit 1 ;;
esac
AGENT="${3:-$TOOL-$ROLE}"
DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(git -C "$DIR" rev-parse --show-toplevel)"
REPO="${VANILLA_REPO:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
STATE="${VANILLA_AGENT_STATE:-$HOME/.vanilla-agents}/$AGENT"
# Unfinished tries on one task before it is skipped. A safety cap, not a tuned value:
# usage-limit stops don't count against it.
MAX_TRIES="${MAX_TRIES:-3}"
# Claude Code permission mode for unattended work: auto has a classifier review each
# action. Override if auto mode isn't available on the plan.
CLAUDE_PERMISSION_MODE="${CLAUDE_PERMISSION_MODE:-auto}"
mkdir -p "$STATE/logs" "$STATE/worktrees"

kind() { case "$MODE" in *pr) echo pr ;; *) echo issue ;; esac; }
log() { echo "$(date -u +%FT%TZ) [$AGENT] $*" | tee -a "$STATE/run.log"; }

exec 9>"$STATE/run.lock"
flock -n 9 || exit 0
command -v "$TOOL" >/dev/null || { log "$TOOL not found"; exit 1; }

run_agent() { # dir prompt logfile
  if [ "$TOOL" = claude ]; then
    (cd "$1" && claude -p "$2" --permission-mode "$CLAUDE_PERMISSION_MODE" --permission-prompts none) >>"$3" 2>&1
  else
    (cd "$1" && codex exec -c sandbox_workspace_write.network_access=true --approve-for-me "$2") >>"$3" 2>&1
  fi
}

hit_limit() { tail -n 40 "$1" | grep -qiE "usage limit|rate limit|limit reached|limit will reset|quota"; }

# Has the agent posted its closing comment on <number> since <time>?
finished() { # number since marker
  gh api "repos/$REPO/issues/$1/comments?since=$2&per_page=100" \
    --jq "[.[] | select(.body | startswith(\"$3\"))] | length" 2>/dev/null | grep -qv '^0$'
}

COMMON="You are $AGENT, an unattended $ROLE agent; nobody can answer questions. Other agents work on this repository at the same time, sharing one GitHub account: touch only the item you were given, and never remove another agent's 'Claimed by' comment or the 'claimed' label from anything else. Follow AGENTS.md and docs/agents/. Everyone researches: decide how deep to go from what is at stake (docs/agents/red-team.md, 'How deep to go'), and go deep when it matters. Never merge, never close issues, never add AI attribution. Never guess a value; when you make any other judgement call that the docs don't settle, keep it easy to undo and open a type:decision-review issue with the options, your choice and why, and how to roll it back (docs/agents/issue-loop.md, 'Judgement calls')."

while true; do
  [ -f "$STATE/STOP" ] && { log "STOP file found; stopping"; exit 0; }
  git -C "$REPO_DIR" fetch -q origin

  if [ -f "$STATE/current" ]; then
    read -r MODE NUM BASE STACKED SINCE <"$STATE/current"
    RESUME=1
  else
    NEXT="$(node "$DIR/next-task.mjs" "$REPO" "$ROLE" "$STATE/skip")" || { log "picking a task failed"; exit 1; }
    [ -n "$NEXT" ] || { log "nothing to do for $ROLE; waiting"; exit 0; }
    read -r MODE NUM BASE STACKED <<<"$NEXT"
    if ! node "$DIR/claim.mjs" "$REPO" "$NUM" "$AGENT" claim; then
      log "#$NUM: another agent claimed it first"
      continue
    fi
    SINCE="$(date -u +%FT%TZ)"
    echo "$MODE $NUM $BASE $STACKED $SINCE" >"$STATE/current"
    RESUME=0
  fi

  # Each task gets its own worktree, so agents never share a working directory.
  WT="$STATE/worktrees/$MODE-$NUM"
  if [ ! -d "$WT" ]; then
    REF="origin/main"
    [ -n "${BASE:-}" ] && [ "$BASE" != "-" ] && REF="origin/$BASE"
    if ! git -C "$REPO_DIR" worktree add -q --detach "$WT" "$REF"; then
      log "#$NUM: no worktree from $REF; skipping"
      node "$DIR/claim.mjs" "$REPO" "$NUM" "$AGENT" release
      echo "$(kind):$NUM" >>"$STATE/skip"
      mv "$STATE/current" "$STATE/last"
      continue
    fi
    case "$MODE" in build | fix-pr) (cd "$WT" && npm ci --silent >/dev/null 2>&1) || log "#$NUM: npm ci failed" ;; esac
  fi

  AGAIN=""
  [ "$RESUME" = 1 ] && AGAIN=" You worked on this before and stopped part way: check git status, branches and the comments on #$NUM, and carry on from there."

  case "$MODE" in
    review-issue)
      DONE="Red team (issue)"
      TASK="Red-team issue #$NUM (follow 'Red-teaming an issue' in docs/agents/red-team.md). Don't build it. You are in a worktree of main at $WT; don't commit or push. Post one comment on #$NUM that starts with the line 'Red team (issue)', with the table and the depth you chose. If no row is unsupported, add the red-teamed label and remove needs-changes. If any is, add the needs-changes label, open research-needed issues for what needs evidence and, unless the issue is an epic, decision or question, add 'Blocked by #N' lines for them to the issue. For epics, decisions and questions, comment only." ;;
    review-pr)
      DONE="Red team (PR)"
      TASK="Red-team pull request #$NUM (follow 'Red-teaming a pull request' in docs/agents/red-team.md). Check out its branch in $WT (gh pr checkout $NUM) to read it; don't commit or push. Post one comment on the PR that starts with the line 'Red team (PR)', with the table and the depth you chose. If no row is unsupported, add the red-teamed label. If any is, add the needs-changes label so a builder fixes it." ;;
    fix-pr)
      DONE="Status: ready for red team"
      TASK="The red team sent back pull request #$NUM (branch $BASE). In $WT, check out that branch, read the latest 'Red team (PR)' comment, and answer every unsupported row on its merits, following 'Answering the red team' in docs/agents/issue-loop.md: fix it in the PR, ticket it (a research-needed issue, linked), or reply with a short rebuttal that cites the evidence. If the same point has already gone two rounds, or it is a judgement call, open a type:decision-review issue with both sides and move on. Run npm run check, push, remove the needs-changes and red-teamed labels so the red team reviews it again, and post a PR comment that starts with the line 'Status: ready for red team' and lists what changed." ;;
    research)
      DONE="Status: "
      TASK="Research issue #$NUM following 'Doing the research' in docs/agents/research-needed.md. You are in a worktree of main at $WT. Assign the issue to yourself, branch with the naming in AGENTS.md, and put the findings in a PR against main that closes #$NUM: the research note (with a quality rating for every source), the parameter rows and any ADR changes, all marked Proposed. Don't decide the value for the maintainers. When npm run check passes, mark the PR ready (not before) and post the report from AGENTS.md on issue #$NUM, starting with 'Status: '." ;;
    build)
      DONE="Status: "
      STACK="Open the draft PR against main."
      [ "$STACKED" != "-" ] && STACK="This issue is stacked on PR #$STACKED: branch from $BASE, open the draft PR against $BASE (gh pr create --draft --base $BASE), and make the first line of its body: Stacked on #$STACKED"
      TASK="Build issue #$NUM following docs/agents/issue-loop.md. The red team has already reviewed the issue: read its 'Red team (issue)' comment and respect it. Skip the issue loop's own red-team steps; red-team agents review your PR. You are in a worktree at $WT, detached at $BASE. Create your branch with the naming in AGENTS.md and assign the issue to yourself. $STACK When done and npm run check passes, mark the PR ready (not before) and post the report from AGENTS.md on issue #$NUM, starting with 'Status: '." ;;
  esac

  LOG="$STATE/logs/$MODE-$NUM.log"
  if [ "$RESUME" = 1 ]; then log "#$NUM: resuming $MODE"; else log "#$NUM: starting $MODE"; fi
  run_agent "$WT" "$COMMON
$TASK$AGAIN Then stop." "$LOG"
  CODE=$?

  if finished "$NUM" "$SINCE" "$DONE"; then
    log "#$NUM: $MODE finished"
    node "$DIR/claim.mjs" "$REPO" "$NUM" "$AGENT" release
    git -C "$REPO_DIR" worktree remove --force "$WT" 2>/dev/null
    mv "$STATE/current" "$STATE/last"
    : >"$STATE/tries"
    continue
  fi

  if hit_limit "$LOG"; then
    log "#$NUM: stopped at a usage limit; resumes when revived"
    exit 2
  fi

  TRIES=$(( $(wc -l <"$STATE/tries" 2>/dev/null || echo 0) + 1 ))
  echo "$NUM" >>"$STATE/tries"
  log "#$NUM: $MODE ended without its closing comment (exit $CODE, try $TRIES of $MAX_TRIES)"
  if [ "$TRIES" -ge "$MAX_TRIES" ]; then
    log "#$NUM: giving up on $MODE; see $LOG"
    node "$DIR/claim.mjs" "$REPO" "$NUM" "$AGENT" release
    echo "$(kind):$NUM" >>"$STATE/skip"
    mv "$STATE/current" "$STATE/last"
    : >"$STATE/tries"
  fi
  [ "$CODE" -ne 0 ] && exit 1
done
