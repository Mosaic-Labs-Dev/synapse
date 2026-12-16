# Running issues unattended

How coding agents (Claude Code or Codex) work through the open issues on their own, for example overnight, without breaking `main` or inventing values. Nothing merges while it runs: a maintainer reviews and merges in the morning.

## The shape

```
start:   scripts/overnight/supervise.sh claude      (on the maintainer's own machine)
loop:    pick the next issue ─▶ if it can't be built: red-team it only
                            ─▶ if it can: red-team the issue ─▶ agent works it in its own worktree ─▶ draft PR ─▶ red-team the PR (other tool) ─▶ ready PR ─▶ report on the issue
stops:   no issue ready, or usage limit ─▶ supervisor tries again every 10 minutes
morning: scripts/overnight-report.sh ─▶ review, merge stacks bottom up, decide Proposed values
```

## 1. What gets worked

There is no hand-picked batch. The run goes through **every open issue** in priority order, until there is nothing left or the usage limit runs out:

- **Every issue can be red-teamed.** An issue the run can't build (an epic, a decision, a question, or one that is blocked) still gets a review-only pass: the agent red-teams it, researches as deep as the stakes call for, posts the findings on the issue, and opens `research-needed` issues for gaps. It doesn't edit epics, decisions or questions; people own those. Issues labelled `red-teamed`, or already reviewed this run, are skipped.
- **Buildable issues are built**, with their own issue red team first and a PR red team at the end.

How deep each red team and research pass goes is the agent's call, scaled to what is at stake ([how deep to go](red-team.md#how-deep-to-go)).

The run doesn't build:

- epics (`type:epic`), decisions for people (`type:decision-review`), open questions (`type:question`);
- issues marked `status:blocked` or `status:needs-info`, and `size:L` issues (split them first);
- issues assigned to someone other than the person the agents work for;
- issues that already have an open PR;
- issues it has given up on this run (listed in `~/.vanilla-agents/skip`; these aren't reviewed either).

`research-needed` issues are included: they produce a sourced note and a proposed value, and don't touch running code.

To keep an issue from being built, give it one of the labels above (usually `status:blocked`). To skip its review too, add `red-teamed`.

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
- If the PR below changes after a stacked PR started (say, a red-team fix), whoever next works on the stacked PR merges the lower branch into its own branch and re-runs `npm run check`. No rebases or force-pushes.
- A stacked PR is only ready if every PR below it is ready. If a lower PR gets stuck as a draft, everything above it stays a draft too, and the morning report says which PR the stack is stuck on.

### Merging stacks in the morning

Merge from the bottom of each stack up, one PR at a time:

1. Squash-merge the bottom PR into `main`. Its branch is deleted, and GitHub retargets the next PR in the stack to `main`.
2. On that next PR, press **Update branch** (or merge `main` into it). The squash commit and the original commits contain the same change, so this is normally clean, and afterwards the diff shows only that PR's own change again.
3. Wait for its CI, then squash-merge it. Repeat up the stack.

Independent PRs (base `main`) can be merged in any order.

## 3. One issue at a time

The run works one issue at a time, each in a fresh `git worktree` under `~/.vanilla-agents/worktrees/`, so the agent never touches your own checkout. One at a time keeps merge conflicts out of the night and keeps the stacking simple. A lock file stops a second copy starting.

The pieces, all in `scripts/overnight/`:

| Script | Does |
|---|---|
| `next-issue.mjs` | Picks the next issue: to build (with its base branch, section 2) or to red-team only. Read-only |
| `run.sh` | Works issues one after another; resumes an unfinished issue first; exits when nothing is ready or the agent stops |
| `supervise.sh` | Starts `run.sh`, then starts it again every 10 minutes, so the run picks up after a usage limit resets or when a blocker's PR becomes ready |
| `red-team.sh` | Runs the red-team review of an issue or a PR in a fresh session of the other tool |

State and logs live in `~/.vanilla-agents/`: `run.log` (one line per event), `logs/issue-N.log` (the agent's full output), `current` (the issue in progress), `skip`, `reviewed`.

## 4. Review gates

A PR is marked **ready** only when all of these pass; otherwise it stays a **draft**:

1. `npm run check` passes locally and the `check` and `title` CI jobs pass.
2. A **red-team pass by the other tool**, on the issue before building and on the PR before it is ready: Codex reviews Claude Code's work and Claude Code reviews Codex's, using [red-team.md](red-team.md). A reviewer that didn't write the code is less likely to accept its assumptions. Zero unsupported rows. Clean passes get the `red-teamed` label, so in the morning `is:pr is:open label:red-teamed` lists what's ready to merge.
3. The issue report from AGENTS.md is posted.

**Nobody merges overnight.** Agents never merge, so every change to `main` is still a person's decision. Stacking (above) keeps dependent work moving without merges.

## 5. Failures and how they surface

| What happens | What the agent does | Where it shows up |
|---|---|---|
| A value or claim has no source | Opens `research-needed`, stops or uses a `TBD` tunable as the issue allows | Issue report; morning report lists new research issues |
| Blocked by another issue | Adds `Blocked by #N`, comments, stops | Issue comment |
| CI fails on the PR | Fixes it within the issue's scope; if the same failure comes back after one fix, stops | Draft PR with the log in a comment |
| CI fails on something it didn't change | Opens `type:bug` with the log, stops | New issue |
| `main` goes red | The next issue the run picks is the `P0` fix, if one is filed | Morning report, first line |
| Guard hook blocks a command | Stops and reports; never works around it | Issue report |
| Usage limit reached | The run stops; the supervisor starts it again every 10 minutes, and it resumes the same issue once the limit resets | `~/.vanilla-agents/run.log` |
| Agent ends without a report | The run resumes the issue; after `MAX_TRIES` unfinished tries it posts `Status: stopped` and moves on | Issue comment; morning report |

## 6. Morning

Run `scripts/overnight-report.sh` (it reads the run's start time from `~/.vanilla-agents/started`). It lists, per issue: PR and state (ready, draft, none), checks, red-team unsupported count, new issues opened, and minutes taken against the size label. Then:

1. Merge ready PRs bottom up through any stacks (or say which to merge).
2. Read the drafts' last comments; requeue, split or rewrite those issues.
3. Decide the research issues' proposed values (they stay `Proposed` until a person accepts them).
4. Compare minutes taken with `size:` estimates, so size labels come from data.

## Starting and stopping

Run it on your own machine (in WSL on Windows), not from a cloud session, so commits and PRs are made with your own `gh` and git identity.

Once:

1. `gh auth status` shows you signed in, and `git config user.name` / `user.email` are your name and GitHub noreply email.
2. Claude Code: open `claude` in the repo once and trust the folder. Codex: open `codex` in the repo once, trust it, and approve the project hook with `/hooks` (Codex skips untrusted project hooks).
3. Keep the machine awake overnight (Windows: Settings > System > Power, sleep "Never" while plugged in).

Each run:

```bash
cd ~/code/vanilla && git switch main && git pull
rm -rf ~/.vanilla-agents/STOP ~/.vanilla-agents/started ~/.vanilla-agents/skip ~/.vanilla-agents/reviewed
scripts/overnight/supervise.sh claude      # or: codex
```

Leave the terminal open. To stop after the current issue: `touch ~/.vanilla-agents/STOP`. To stop at once: Ctrl-C (the issue resumes next time).

`run.sh` uses `claude -p --permission-mode auto --permission-prompts none` ([Claude Code headless docs](https://code.claude.com/docs/en/headless)) or `codex exec --sandbox workspace-write --approve-for-me` with network access on ([Codex non-interactive docs](https://developers.openai.com/codex/noninteractive)). If your plan has no auto mode, set `CLAUDE_PERMISSION_MODE` to another mode.
