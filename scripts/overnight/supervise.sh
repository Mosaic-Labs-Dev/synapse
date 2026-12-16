#!/usr/bin/env bash
# Keeps one agent going: starts scripts/overnight/run.sh, and every 10 minutes starts it
# again, so work resumes on its own after a usage limit resets or when new work appears
# (a PR to review, an issue that becomes ready). Run one per agent, each in its own
# terminal or tmux window. See docs/agents/overnight-run.md.
# Usage: scripts/overnight/supervise.sh <claude|codex> [builder|red-team] [agent-name]
#   The role is builder unless red-team is given.
# Stop:  Ctrl-C, or touch ~/.vanilla-agents/<agent-name>/STOP to stop after the current task.
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
AGENT="${3:-${1:-}-${2:-builder}}"
STATE="${VANILLA_AGENT_STATE:-$HOME/.vanilla-agents}/$AGENT"
while true; do
  [ -f "$STATE/STOP" ] && { echo "STOP file found; exiting. Delete $STATE/STOP to run again."; exit 0; }
  "$DIR/run.sh" "$@"
  echo "$(date -u +%FT%TZ) [$AGENT] run.sh exited ($?); checking again in 10 minutes"
  sleep 600
done
