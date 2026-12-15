#!/usr/bin/env bash
# Morning summary of an unattended agent run (docs/agents/overnight-run.md).
# Lists each issue in the milestone with its pull request, the branch it targets
# (main, or the branch below it in a stack) and its last report,
# then the issues opened during the run. Read-only: it changes nothing.
# Usage: scripts/overnight-report.sh <milestone-title> [owner/repo]
set -euo pipefail
MILESTONE="${1:?usage: $0 <milestone-title> [owner/repo]}"
REPO="${2:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

echo "# Overnight report: $MILESTONE ($REPO)"
echo
MAIN_SHA="$(gh api "repos/$REPO/commits/main" --jq .sha)"
MAIN_STATE="$(gh api "repos/$REPO/commits/$MAIN_SHA/check-runs" --jq '[.check_runs[].conclusion] | if any(. == "failure") then "RED" elif all(. == "success") then "green" else "pending" end')"
echo "main: $MAIN_STATE"
echo

STARTED="$(gh api "repos/$REPO/milestones?state=all&per_page=100" --jq ".[] | select(.title == \"$MILESTONE\") | .created_at")"
[ -n "$STARTED" ] || { echo "No milestone called $MILESTONE"; exit 1; }

echo "## Issues"
echo
echo "| Issue | Size | State | PR | PR state | Base | Last report |"
echo "|---|---|---|---|---|---|---|"
gh issue list -R "$REPO" --milestone "$MILESTONE" --state all --limit 200 \
  --json number,title,state,labels --jq '.[] | [.number, .title, .state, ([.labels[].name | select(startswith("size:"))] | join(","))] | @tsv' |
while IFS=$'\t' read -r num title state size; do
  # The newest pull request that mentions the issue (agents write "Closes #N" in the body).
  pr="$(gh api "repos/$REPO/issues/$num/timeline?per_page=100" --jq '[.[] | select(.event == "cross-referenced" and .source.issue.pull_request != null) | .source.issue] | last // empty | "\(.number)\t\(if .pull_request.merged_at then "merged" elif .draft then "draft" elif .state == "closed" then "closed" else "ready" end)"')"
  pr_num="${pr%%$'\t'*}"; pr_state="${pr#*$'\t'}"
  # Stacked PRs target the branch of the PR below them instead of main.
  base=""; [ -n "$pr_num" ] && base="$(gh api "repos/$REPO/pulls/$pr_num" --jq .base.ref)"
  last="$(gh api "repos/$REPO/issues/$num/comments?per_page=100" --jq '[.[] | select(.body | startswith("Status:"))] | last | .body // "" | split("\n") | map(select(startswith("Status:") or startswith("Time:"))) | join(" / ")')"
  echo "| #$num $title | ${size:--} | $state | ${pr_num:+#$pr_num} | ${pr_state:-none} | ${base:--} | $last |"
done

echo
echo "## Issues opened during the run"
echo
gh issue list -R "$REPO" --state open --limit 200 --search "created:>=$STARTED" \
  --json number,title,labels --jq '.[] | "- #\(.number) \(.title) [\([.labels[].name] | join(", "))]"'
