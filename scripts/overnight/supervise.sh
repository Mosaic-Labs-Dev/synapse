#!/usr/bin/env bash
# Keeps an unattended run going: starts scripts/overnight/run.sh, and every 10 minutes
# starts it again, so work resumes on its own after a usage limit resets or when
# blocked issues become ready. Leave it running in a terminal (or tmux).
# Usage: scripts/overnight/supervise.sh [claude|codex]
# Stop:  Ctrl-C here, or touch ~/.vanilla-agents/STOP to stop after the current issue.
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
STATE="${VANILLA_AGENT_STATE:-$HOME/.vanilla-agents}"
while true; do
  [ -f "$STATE/STOP" ] && { echo "STOP file found; exiting. Delete $STATE/STOP to run again."; exit 0; }
  "$DIR/run.sh" "${1:-claude}"
  echo "$(date -u +%FT%TZ) run.sh exited ($?); checking again in 10 minutes"
  sleep 600
done
