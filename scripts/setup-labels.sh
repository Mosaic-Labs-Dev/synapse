#!/usr/bin/env bash
# Creates or updates the Synapse triage labels. Safe to re-run (uses --force).
# Usage: scripts/setup-labels.sh [owner/repo] [--prune-defaults]
set -euo pipefail

REPO_ARGS=()
PRUNE=false
for arg in "$@"; do
  case "$arg" in
    --prune-defaults) PRUNE=true ;;
    *) REPO_ARGS=(-R "$arg") ;;
  esac
done

label() { gh label create "$1" --color "$2" --description "$3" --force "${REPO_ARGS[@]}"; }

# Priority: how urgent it is (rules in CONTRIBUTING.md)
label "P0"                 "b60205" "Urgent: fix before anything else"
label "P1"                 "d93f0b" "High: pick up next"
label "P2"                 "fbca04" "Planned work"
label "P3"                 "c5def5" "Backlog: nice to have"

# Critical path: blocks other planned work
label "critical-path"      "000000" "Blocks other planned work"

# Severity: how bad a bug is (bugs only)
label "sev:critical"       "e11d21" "Core flow broken, data loss, or no workaround"
label "sev:major"          "eb6420" "Important feature broken, workaround exists"
label "sev:minor"          "fef2c0" "Cosmetic or small annoyance"

# Type
label "type:bug"           "d73a4a" "Something is broken"
label "type:feature"       "a2eeef" "New capability"
label "type:enhancement"   "84b6eb" "Improve something that already works"
label "type:decision-review" "f9d0c4" "Revisit a decision, even if already implemented"
label "type:question"      "cc317c" "Needs an answer or discussion, not code yet"
label "type:task"          "bfdadc" "Planned work that is not a feature"
label "type:docs"          "0075ca" "Documentation"
label "type:spike"         "d4c5f9" "Time-boxed research or experiment"
label "type:chore"         "ededed" "Tooling, deps, refactor, CI"

# Area
label "area:skill"         "1d76db" "Tutor skill: prompts, concept files, learner record"
label "area:mcp-server"    "5319e7" "MCP server and tools"
label "area:widget"        "0e8a16" "MCP App widget / tutor UI"
label "area:docs"          "006b75" "README, guides, site"
label "area:infra"         "5f6368" "CI, build, repo setup"

# Size: estimate for planning
label "size:S"             "c2e0c6" "Under 1 hour"
label "size:M"             "7bcc8a" "1 to 3 hours"
label "size:L"             "2b7a3b" "Over 3 hours: split it"

# Status (the project board tracks Todo / In progress / Done)
label "status:needs-triage" "fbca04" "New, priority not confirmed yet"
label "status:blocked"     "b60205" "Waiting on something else"
label "status:needs-info"  "d876e3" "Waiting on the reporter"

# Open-source contributors (GitHub defaults, kept)
label "good first issue"   "7057ff" "Good for newcomers"
label "help wanted"        "008672" "Extra attention is needed"

if $PRUNE; then
  # GitHub defaults that overlap with the type: labels above
  for l in bug enhancement documentation question invalid; do  # replaced by type: labels
    gh label delete "$l" --yes "${REPO_ARGS[@]}" 2>/dev/null || true
  done
fi
echo "Labels ready."
