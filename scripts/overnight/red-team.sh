#!/usr/bin/env bash
# Red-team review of a pull request by a fresh agent session (docs/agents/red-team.md).
# Uses the other tool from the one that wrote the code when it is installed, so the
# reviewer doesn't share the author's assumptions; otherwise a fresh session of the same tool.
# Prints the review table. Read-only.
# Usage: scripts/overnight/red-team.sh <pr-number> [author-tool: claude|codex]
set -euo pipefail
PR="${1:?usage: $0 <pr-number> [claude|codex]}"
AUTHOR="${2:-claude}"
REPO_DIR="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
REPO="${VANILLA_REPO:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
gh api "repos/$REPO/pulls/$PR" -H "Accept: application/vnd.github.diff" >"$TMP/pr.diff"

PROMPT="You are the red-team reviewer for pull request #$PR in $REPO. You did not write it and you don't trust it.
Read $REPO_DIR/AGENTS.md and $REPO_DIR/docs/agents/red-team.md, then the diff in $TMP/pr.diff, the changed files in full in $REPO_DIR, and the ADRs and docs/parameters.md rows the diff touches.
Follow red-team.md exactly and print only its output: the table and the count of unsupported rows. Don't edit files or run anything that changes state."

REVIEWER=claude
[ "$AUTHOR" = claude ] && command -v codex >/dev/null && REVIEWER=codex
[ "$AUTHOR" = codex ] && ! command -v claude >/dev/null && REVIEWER=codex

if [ "$REVIEWER" = codex ]; then
  (cd "$REPO_DIR" && codex exec --sandbox read-only -o "$TMP/out.md" "$PROMPT" >/dev/null)
  cat "$TMP/out.md"
else
  (cd "$REPO_DIR" && claude -p "$PROMPT" --permission-mode dontAsk --allowedTools "Read,Grep,Glob" --add-dir "$TMP")
fi
