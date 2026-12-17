# Workflow

Practical habits for working on Vanilla. The rules themselves are in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Keep pull requests small

- **Default: one issue per pull request, about 1 to 3 hours of work.** Found something else? Open a new issue for it.
- Small pull requests get reviewed quickly, rarely conflict, and are easy to revert.
- **Exceptions:**
  - A few small related fixes can share one pull request. List them all.
  - Docs fixes and small changes (typos, config, dependency bumps) need no issue: the body says `No issue: <reason>`.

## Starting work

- **Claim an issue with Assignees** before you start (issue sidebar, or `gh issue edit N --add-assignee @me`). Outside contributors: comment on the issue and a maintainer will assign you.
- Find free work with `is:open is:issue no:assignee`, and your own with `is:open assignee:@me`.
- Can't finish? Unassign yourself and leave a one-line note on where it stands.
- **One issue per branch,** from a fresh `main`:
  `git switch main && git pull && git switch -c feat/12-short-name`

## While working

- **Push often,** even half-finished. Messy commits are fine; the squash-merge replaces them.
- **Open a draft pull request after your first push,** with `Closes #N` (or `No issue: <reason>`), so others can see what you're doing.
- **Stuck?** Say what on in the issue, and a maintainer can add `status:blocked`.

## Merging

- **Never leave `main` broken.** Run `npm run check` before merging. If a merge breaks `main`, fixing it is `P0`.
- Squash-merge with a Conventional Commit title.

## Merge conflicts

1. `git fetch origin && git rebase origin/main` (or `git merge origin/main` if rebasing feels risky).
2. Fix the marked files, `git add` them, then `git rebase --continue`.
3. Not sure which side is right? Ask whoever wrote the other change; don't guess.
4. Want to start over? `git rebase --abort` gets you back to where you were.

## Never destroy work

- **Don't** `git push --force`, `git reset --hard`, `git checkout -- .` or `git clean -fd` on work that isn't pushed.
- In a git mess: `git stash` or commit to a new branch first, then ask.
- Secrets go in `.env`, never in a commit.
