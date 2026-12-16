#!/usr/bin/env bash
# Red-team review of an issue or a pull request by a fresh agent session (docs/agents/red-team.md).
# Uses the other tool from the one that wrote the code when it is installed, so the
# reviewer doesn't share the author's assumptions; otherwise a fresh session of the same tool.
# Prints the review table. Read-only.
# Usage: scripts/overnight/red-team.sh <issue|pr> <number> [author-tool: claude|codex]
set -euo pipefail
KIND="${1:?usage: $0 <issue|pr> <number> [claude|codex]}"
N="${2:?usage: $0 <issue|pr> <number> [claude|codex]}"
AUTHOR="${3:-claude}"
REPO_DIR="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
REPO="${VANILLA_REPO:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if [ "$KIND" = pr ]; then
  gh api "repos/$REPO/pulls/$N" -H "Accept: application/vnd.github.diff" >"$TMP/input.txt"
  PROMPT="You are the red-team reviewer for pull request #$N in $REPO. You did not write it and you don't trust it.
Read $REPO_DIR/AGENTS.md and $REPO_DIR/docs/agents/red-team.md, then the diff in $TMP/input.txt, the changed files in full in $REPO_DIR, and the ADRs and docs/parameters.md rows the diff touches.
Follow 'How deep to go' and 'Red-teaming a pull request' in red-team.md: you decide the depth from what is at stake, and research sources when it matters and print only its output: the table and the count of unsupported rows. Don't edit files or run anything that changes state."
elif [ "$KIND" = issue ]; then
  gh api "repos/$REPO/issues/$N" --jq '"# #\(.number) \(.title)\nLabels: \([.labels[].name] | join(", "))\n\n\(.body)"' >"$TMP/input.txt"
  PROMPT="You are the red-team reviewer for issue #$N in $REPO. You did not write it and you don't trust it.
Read $REPO_DIR/AGENTS.md and $REPO_DIR/docs/agents/red-team.md, then the issue in $TMP/input.txt, and the ADRs, docs/parameters.md rows and code it touches in $REPO_DIR.
Follow 'How deep to go' and 'Red-teaming an issue' in red-team.md: you decide the depth from what is at stake, and research sources when it matters and print only its output: the table and the count of unsupported rows. Don't edit files or run anything that changes state."
else
  echo "usage: $0 <issue|pr> <number> [claude|codex]"; exit 1
fi

REVIEWER=claude
[ "$AUTHOR" = claude ] && command -v codex >/dev/null && REVIEWER=codex
[ "$AUTHOR" = codex ] && ! command -v claude >/dev/null && REVIEWER=codex

if [ "$REVIEWER" = codex ]; then
  (cd "$REPO_DIR" && codex exec --sandbox read-only -o "$TMP/out.md" "$PROMPT" >/dev/null)
  cat "$TMP/out.md"
else
  (cd "$REPO_DIR" && claude -p "$PROMPT" --permission-mode dontAsk --allowedTools "Read,Grep,Glob,WebSearch,WebFetch" --add-dir "$TMP")
fi
