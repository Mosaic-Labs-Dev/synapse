#!/usr/bin/env bash
# Brings `dev` up to date with main after a maintainer squash-merges a dev -> main
# pull request (docs/agents/overnight-run.md, "Morning"). It merges main into dev
# with an ordinary merge commit and pushes it: no force-push, no history rewrite,
# and open pull requests into dev are untouched. The squash commit on main has the
# same content as dev, so the merge changes no files; it only records that main is
# included, so the next dev -> main pull request shows only new work.
#
# Run by a maintainer, not by agents. Usage: scripts/overnight/sync-dev.sh
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
git fetch -q origin main dev
WT="$(mktemp -d)"
trap 'git worktree remove --force "$WT" >/dev/null 2>&1 || true' EXIT
git worktree add -q --detach "$WT" origin/dev
cd "$WT"
if git merge-base --is-ancestor origin/main HEAD; then
  echo "dev already contains main; nothing to do"
  exit 0
fi
git merge --no-ff --no-edit -m "chore: merge main into dev" origin/main
git push -q origin HEAD:refs/heads/dev
echo "dev now contains main"
