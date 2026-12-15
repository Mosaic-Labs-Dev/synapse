# Sprint habits

One screen. Read it once, follow it all sprint. (Our default branch is `main`; read `master` if yours hasn't been renamed.)

## The rule: small PRs
- **Default: one issue per PR, about 1 to 3 hours of work.** Found something else? Open a new issue for it.
- Small PRs get reviewed in minutes, rarely conflict, and are easy to revert. In a 24-hour sprint that is the whole game.
- **Exceptions:**
  - The initial project skeleton is one bigger PR, built by one person before anyone else branches.
  - A few tiny related fixes can share one PR (list them all).
  - Tiny changes (typos, docs, config, dependency bumps) need no issue: the PR body says `No issue: <reason>`.
- **Needs an issue first:** anything over ~30 minutes, or anything someone else might also pick up.

## Raising issues
- Anyone can open an issue any time: bug, feature, enhancement, question, or a **decision review** for something already built.
- Label it so people know what it is before opening it. Several labels are fine if they're all accurate (type + area, plus `critical-path` if it is).

## Starting work
- **Claim with Assignees, not labels.** Assign yourself before you start (issue sidebar, or `gh issue edit N --add-assignee @me`) and move it to *In progress*.
- **Never take an issue assigned to someone else.** Ask them in chat instead.
- Find free work with the filter `is:open no:assignee`; your own with `is:open assignee:@me`.
- Dropping an issue? Unassign yourself and leave a one-line note on where it stands.
- **One issue per branch.** Branch from fresh `main`:
  `git switch main && git pull && git switch -c feat/12-short-name`
- **Triage first:** whoever is free checks `label:status:needs-triage`, fixes priorities and labels, and reorders the board (a couple of minutes, no triage lead).
- Pick the highest priority first: P0, then P1 on the critical path, then P2.

## While working
- **Push at least every hour**, even half-finished: `git commit -am "wip: ..." && git push`. Messy commits are fine; the squash-merge replaces them.
- **Open a draft PR after your first push**, with `Closes #N` (or `No issue: <reason>`), so others can see what you're doing.
- **Stuck for 30 minutes?** Add `status:blocked`, say why in the issue, and take the next task.

## Merging
- **Never leave `main` broken.** Run it locally before merging. If you break it, fixing it is P0 and you own it.
- Squash-merge with a Conventional Commit title. Tell the team chat when you merge something others depend on.

## Merge conflicts
1. `git fetch origin && git rebase origin/main` (or `git merge origin/main` if rebasing feels risky).
2. Fix the marked files, `git add` them, then `git rebase --continue`.
3. Not sure which side is right? Ask whoever wrote the other change; don't guess.
4. Panicking? `git rebase --abort` gets you back to where you were.

## Never destroy work
- **Don't** `git push --force`, `git reset --hard`, `git checkout -- .` or `git clean -fd` on work that isn't pushed.
- In a git mess: `git stash` or commit to a new branch first, then ask.
- Secrets go in `.env`, never in a commit.

## Sleep-shift handoffs
Before you sleep:
- Push everything and leave a comment on each open issue: **done / next step / gotchas**.
- Unassign yourself from anything you won't finish, so someone else can take it.
- Post the handoff in the team chat.

When you wake: read the handoff and pull `main` before anything else.
