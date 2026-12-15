#!/usr/bin/env bash
# Squash-merge only, PR title as the whole commit message, auto-delete branches,
# private vulnerability reporting, and protect the default branch (main or master):
# changes go through PRs, CI and the PR-title check must pass, no force-push.
# Usage: scripts/setup-repo-settings.sh owner/repo
set -euo pipefail
REPO="${1:?usage: $0 owner/repo}"
BRANCH="$(gh api "repos/$REPO" --jq .default_branch)"

gh api -X PATCH "repos/$REPO" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true -F allow_auto_merge=true \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=BLANK \
  -F has_issues=true >/dev/null

# Set required_approving_review_count to 1 or more to require reviews before merging.
gh api -X PUT "repos/$REPO/branches/$BRANCH/protection" --input - >/dev/null <<'JSON'
{
  "required_status_checks": { "strict": false, "contexts": ["check", "title"] },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_linear_history": true
}
JSON

gh api -X PUT "repos/$REPO/private-vulnerability-reporting" >/dev/null

echo "Repo settings applied to $REPO (protected branch: $BRANCH)."
