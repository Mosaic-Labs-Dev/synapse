# Running a batch of issues unattended

How to hand a batch of issues to coding agents (Claude Code and Codex) and have them worked through overnight without breaking `main` or inventing values. Status: **proposed**; nothing here runs until a maintainer starts it.

## The shape

```
evening: pick batch ─▶ readiness check ─▶ fix gaps ─▶ start
night:   orchestrator ─▶ worker per issue (own worktree) ─▶ draft PR ─▶ CI ─▶ red team (other tool) ─▶ ready PR
morning: scripts/overnight-report.sh ─▶ review, merge, decide research issues
```

## 1. Evening: choose the batch

- Put the batch in a GitHub **milestone** named `overnight-YYYY-MM-DD`, and assign every issue in it to the person the agents work for.
- Each issue needs: a "Done when" list, `size:S` or `size:M`, one area label, a priority, and `Blocked by #N` lines for anything it depends on.
- `research-needed` issues are good overnight work: they produce a sourced note and a proposed value, and they don't touch running code.
- Run the **readiness check**: an agent reads every issue in the milestone and lists the ones that fail the list above, plus any dependency cycles and any issue whose blocker is outside the batch and still open. Fix those, or drop them from the milestone, before starting.

## 2. Order and dependencies

Nothing merges overnight, so work that depends on other work is **stacked**: built on top of its blocker's branch instead of on `main`.

- Build the dependency graph from the `Blocked by #N` lines (and GitHub's "blocked by" relationships if set).
- Within what's ready: `P0`, `critical-path`, `P1`, `P2`; then issues that unblock the most others; then the lowest number.

### Which base each issue gets

| The issue's blockers | Branch from | PR targets |
|---|---|---|
| None, or all merged | fresh `main` | `main` |
| Exactly one still open, and its PR is **ready** (CI green, red team clean) | the blocker's branch | the blocker's branch |
| One still open, its PR not ready yet | wait | |
| Two or more still open | wait (a branch can only sit on one other) | |

A chain looks like this. Issue 12 has no blockers, 13 is blocked by 12, 14 by 13, and 15 has no blockers:

```
main ── PR for #12 (base main) ── PR for #13 (base: #12's branch) ── PR for #14 (base: #13's branch)
main ── PR for #15 (base main)
```

- Each stacked PR shows only its own change, because its base is the branch below it.
- The PR body says `Stacked on #<PR below>` as its first line, so the chain can be read from any PR in it.
- If the PR below changes after a stacked PR started (say, a red-team fix), the worker on the stacked PR merges the lower branch into its own branch and re-runs `npm run check`. No rebases or force-pushes.
- A stacked PR is only ready if every PR below it is ready. If a lower PR gets stuck as a draft, everything above it stays a draft too, and the morning report says which PR the stack is stuck on.

### Merging stacks in the morning

Merge from the bottom of each stack up, one PR at a time:

1. Squash-merge the bottom PR into `main`. Its branch is deleted, and GitHub retargets the next PR in the stack to `main`.
2. On that next PR, press **Update branch** (or merge `main` into it). The squash commit and the original commits contain the same change, so this is normally clean, and afterwards the diff shows only that PR's own change again.
3. Wait for its CI, then squash-merge it. Repeat up the stack.

Independent PRs (base `main`) can be merged in any order.

## 3. Parallelism

- One worker per issue, each in its own `git worktree` and branch, so workers never share a working directory.
- **At most one worker per area label at a time.** Issues in the same area tend to touch the same files; this keeps merge conflicts rare without guessing a number.
- The total number of workers is set by the budget for the night (each tool's own usage or spend limit), not by a fixed figure. Record the number used in the morning report so the next run can be sized from data.
- Workers run headless (`claude -p` for Claude Code, `codex exec` for Codex) with the repository's instructions loaded, and with the guard hook active ([scripts/agent-guard.mjs](../../scripts/agent-guard.mjs)).

## 4. Review gates

A PR is marked **ready** only when all of these pass; otherwise it stays a **draft**:

1. `npm run check` passes locally and the `check` and `title` CI jobs pass.
2. A **red-team pass by the other tool**: Codex reviews Claude Code's PRs and Claude Code reviews Codex's, using [red-team.md](red-team.md). A reviewer that didn't write the code is less likely to accept its assumptions. Zero unsupported rows.
3. The issue report from AGENTS.md is posted.

**Nobody merges overnight.** Agents never merge, so every change to `main` is still a person's decision. Stacking (above) keeps dependent work moving without merges.

## 5. Failures and how they surface

| What happens | What the agent does | Where it shows up |
|---|---|---|
| A value or claim has no source | Opens `research-needed`, stops or uses a `TBD` tunable as the issue allows | Issue report; morning report lists new research issues |
| Blocked by another issue | Adds `Blocked by #N`, comments, stops | Issue comment |
| CI fails on the PR | Fixes it within the issue's scope; if the same failure comes back after one fix, stops | Draft PR with the log in a comment |
| CI fails on something it didn't change | Opens `type:bug` with the log, stops | New issue |
| `main` goes red | All workers stop starting new issues; one worker takes the fix as `P0` | Morning report, first line |
| Guard hook blocks a command | Stops and reports; never works around it | Issue report |
| Worker crashes or runs out of budget | The orchestrator marks the issue `status:blocked` with a comment | Morning report |

## 6. Morning

Run `scripts/overnight-report.sh <milestone>`. It lists, per issue: PR and state (ready, draft, none), checks, red-team unsupported count, new issues opened, and minutes taken against the size label. Then:

1. Merge ready PRs bottom up through any stacks (or say which to merge).
2. Read the drafts' last comments; requeue, split or rewrite those issues.
3. Decide the research issues' proposed values (they stay `Proposed` until a person accepts them).
4. Compare minutes taken with `size:` estimates, to size the next batch from data.

## Where it runs

On the maintainer's own machine (WSL, clone under `~/code/`), with `gh` signed in, so the agents use the same credentials and the guard hook runs locally. Cloud runners (Claude Code on the web, Codex cloud) work too, but each needs the repository's hooks trusted and its own GitHub access.
