#!/usr/bin/env bash
# Morning summary of an unattended agent run (docs/agents/overnight-run.md).
# Lists every pull request, issue report and red-team review since a given time,
# with the branch each PR targets (main, or the branch below it in a stack),
# then the issues opened during the run. Read-only: it changes nothing.
# Usage: scripts/overnight-report.sh [since-ISO-time] [owner/repo]
#        (default: 24 hours ago)
set -euo pipefail
SINCE="${1:-$(date -u -d '24 hours ago' +%FT%TZ)}"
REPO="${2:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

echo "# Agent run since $SINCE ($REPO)"
echo
MAIN_SHA="$(gh api "repos/$REPO/commits/main" --jq .sha)"
echo "main: $(gh api "repos/$REPO/commits/$MAIN_SHA/check-runs" --jq '[.check_runs[].conclusion] | if any(. == "failure") then "RED" elif all(. == "success") then "green" else "pending" end')"
echo

echo "## Pull requests opened"
echo
echo "| PR | Title | State | Base | Closes |"
echo "|---|---|---|---|---|"
gh api "repos/$REPO/pulls?state=all&sort=created&direction=desc&per_page=100" \
  --jq ".[] | select(.created_at >= \"$SINCE\") | [.number, .title, (if .merged_at then \"merged\" elif .state == \"closed\" then \"closed\" elif .draft then \"draft\" else \"ready\" end), .base.ref, ([(.body // \"\") | scan(\"(?i)(?:closes|fixes|resolves) #([0-9]+)\") | \"#\" + .[0]] | join(\" \"))] | \"| #\(.[0]) | \(.[1]) | \(.[2]) | \(.[3]) | \(.[4]) |\""
echo

echo "## Issue reports"
echo
gh api "repos/$REPO/issues/comments?since=$SINCE&per_page=100" \
  --jq '.[] | select(.body | startswith("Status:")) | "- #\(.issue_url | split("/") | last): " + (.body | split("\n") | map(select(startswith("Status:") or startswith("Time:") or startswith("Red team:"))) | join(" / "))'
echo

echo "## Red-team reviews"
echo
gh api "repos/$REPO/issues/comments?since=$SINCE&per_page=100" \
  --jq '.[] | select(.body | startswith("Red team (")) | "- #\(.issue_url | split("/") | last): \(.body | split("\n")[0]), \([.body | scan("Unsupported: [0-9]+")] | first // "Unsupported: ?")"'
echo

echo "## Issues opened during the run"
echo
gh api "repos/$REPO/issues?state=open&since=$SINCE&per_page=100" \
  --jq ".[] | select(.pull_request | not) | select(.created_at >= \"$SINCE\") | \"- #\(.number) \(.title) [\([.labels[].name] | join(\", \"))]\""
