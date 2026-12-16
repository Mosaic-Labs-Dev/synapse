# Running agents unattended

How several coding agents work through the open issues on their own, for example overnight, without breaking `main`, clashing with each other or inventing values. Nothing merges while they run: a maintainer reviews and merges in the morning.

## Roles

Each agent has one role. **Every agent is a builder unless it is told to be a red team** when it starts. Any number of agents can run at once, with Claude Code or Codex, on different accounts; they coordinate only through GitHub.

| Role | Picks up, in this order | Leaves behind |
|---|---|---|
| **red-team** | 1. Ready PRs not yet reviewed. 2. Issues not yet reviewed, of every kind (epics, decisions and questions included), by priority. An issue sent back is reviewed again once the research issues blocking it are closed | A `Red team (issue)` or `Red team (PR)` comment with the table and the depth chosen; the `red-teamed` label if nothing is unsupported, otherwise `needs-changes` plus `research-needed` issues for the gaps |
| **builder** | 1. PRs the red team sent back (`needs-changes`). 2. Issues labelled `red-teamed` that are ready to build (below), by priority. 3. With nothing to build, open `research-needed` issues, reviewed or not | A PR (draft while working, ready when `npm run check` passes) and the report on the issue; for a sent-back PR, the fixes or rebuttals and a `Status: ready for red team` comment; a `type:decision-review` issue with rollback steps for each judgement call |

Everyone researches. How deep to go is each agent's call, scaled to what is at stake ([how deep to go](red-team.md#how-deep-to-go)): deep, with primary sources and our own data, when the work changes what students are taught or how they are marked, or when a person will decide from it.

So the flow for one issue is:

```
issue ─▶ red team reviews it ─┬─ clean ─▶ red-teamed ─▶ builder builds ─▶ ready PR ─▶ red team reviews PR ─┬─ clean ─▶ red-teamed PR ─▶ maintainer merges
                              └─ gaps ──▶ needs-changes + research-needed issues                         └─ gaps ──▶ needs-changes ─▶ builder fixes ─▶ (review again)
```

Builders don't build anything the red team hasn't passed, and don't run their own red-team steps: the red-team agents do both reviews. Research issues go through the same flow: a builder does the research and opens a PR with the findings, and the red team checks every source says what the PR claims.

## Claims: how agents avoid clashing

All agents share one GitHub account, so they claim work with a label and a comment ([scripts/overnight/claim.mjs](../../scripts/overnight/claim.mjs)):

1. An agent picks the next item for its role that isn't labelled `claimed`.
2. It adds the `claimed` label and a comment `Claimed by <agent-name>`.
3. It re-reads the comments. If its claim is the oldest, the item is its own; otherwise it deletes its comment and picks again.
4. When it finishes, it deletes its claim comment and removes the label.

An agent that stops part way (a usage limit) keeps its claim and resumes the same item when it starts again. If an agent is retired for good, remove the `claimed` label from whatever it held.

## What builders don't build

Epics (`type:epic`), decisions (`type:decision-review`), questions (`type:question`), `status:blocked`, `status:needs-info`, `size:L`, and anything that already has an open PR. The red team still reviews them. To keep an issue out of building, give it one of these labels; to skip its review as well, add `red-teamed`.

## Order and dependencies

Within each role's list: `P0`, `critical-path`, `P1`, `P2`, `P3`; then the issues that unblock the most others; then the lowest number. Dependencies come from `Blocked by #N` (or `Depends on #N`) lines and GitHub's "blocked by" relationships. Nothing merges overnight, so work that depends on other work is **stacked**: built on top of its blocker's branch.

### Which base each issue gets

| The issue's blockers | Branch from | PR targets |
|---|---|---|
| None, or all merged | fresh `main` | `main` |
| Exactly one still open, and its PR is ready and labelled `red-teamed` | the blocker's branch | the blocker's branch |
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
- If a lower PR is sent back (`needs-changes`), the PRs above it wait for it; the morning report shows where a stack is stuck.

### Merging stacks in the morning

Merge from the bottom of each stack up, one PR at a time:

1. Squash-merge the bottom PR into `main`. Its branch is deleted, and GitHub retargets the next PR in the stack to `main`.
2. On that next PR, press **Update branch** (or merge `main` into it). The squash commit and the original commits contain the same change, so this is normally clean, and afterwards the diff shows only that PR's own change again.
3. Wait for its CI, then squash-merge it. Repeat up the stack.

Independent PRs (base `main`) can be merged in any order.

## Starting and stopping

Run the agents on a machine you control (in WSL on Windows), not from a cloud session, so commits and PRs are made with your own `gh` and git identity. Each agent runs in its own terminal or tmux window, with its own login:

| Tool | Pick the account with | Log in once with |
|---|---|---|
| Claude Code | `CLAUDE_CONFIG_DIR=<folder>` | `CLAUDE_CONFIG_DIR=<folder> claude`, then `/login` |
| Codex | `CODEX_HOME=<folder>` | `CODEX_HOME=<folder> codex login` |

Without the variable each tool uses its default login. Once per login: open the tool in the repository and trust the folder; for Codex, approve the project hook with `/hooks`.

Start each agent with:

```bash
scripts/overnight/supervise.sh <claude|codex> [red-team] [agent-name]   # builder unless red-team is given
```

For example, two builders and two red teams on four accounts:

```bash
tmux new-session -d -s claude-builder  'scripts/overnight/supervise.sh claude'
tmux new-session -d -s codex-builder   'scripts/overnight/supervise.sh codex'
tmux new-session -d -s claude-red-team 'CLAUDE_CONFIG_DIR=~/.claude-redteam scripts/overnight/supervise.sh claude red-team'
tmux new-session -d -s codex-red-team  'CODEX_HOME=~/.codex-redteam scripts/overnight/supervise.sh codex red-team'
```

`supervise.sh` starts `run.sh` and starts it again every 10 minutes, so an agent picks up after its usage limit resets, and finds new work as other agents create it. Smaller plans hit their limits sooner; the others carry on meanwhile.

To stop one agent after its current task: `touch ~/.vanilla-agents/<agent-name>/STOP` (the default name is `<tool>-<role>`). To stop at once: Ctrl-C in its window, or `tmux kill-session -t <name>`; it resumes the same task next time. Logs: `~/.vanilla-agents/<agent-name>/run.log` and `logs/`.

Keep the machine awake (Windows: Settings > System > Power, sleep "Never" while plugged in).

The scripts, in `scripts/overnight/`: `next-task.mjs` picks the next task for a role (read-only), `claim.mjs` claims and releases, `run.sh` works tasks one at a time in a fresh worktree each, and `supervise.sh` keeps `run.sh` going. Claude Code runs as `claude -p --permission-mode auto --permission-prompts none` ([headless docs](https://code.claude.com/docs/en/headless)); set `CLAUDE_PERMISSION_MODE` if the plan has no auto mode. Codex runs as `codex exec --approve-for-me` (which uses the workspace-write sandbox) with network access on ([non-interactive docs](https://developers.openai.com/codex/noninteractive)).

## Failures and how they surface

| What happens | What the agent does | Where it shows up |
|---|---|---|
| A value or claim has no source | Opens `research-needed`; a builder stops or uses a `TBD` tunable as the issue allows | Issue or PR comment |
| Blocked by another issue | Adds `Blocked by #N`, comments, stops | Issue comment |
| CI fails on the PR | The builder fixes it within the issue's scope; if the same failure comes back after one fix, stops | Draft PR with the log in a comment |
| CI fails on something it didn't change | Opens `type:bug` with the log, stops | New issue |
| Guard hook blocks a command | Stops and reports; never works around it | Issue or PR comment |
| Usage limit reached | That agent stops and keeps its claim; its supervisor retries every 10 minutes and it resumes the same task | `~/.vanilla-agents/<agent>/run.log` |
| Task ends without its closing comment | Resumed; after `MAX_TRIES` unfinished tries the agent releases it and skips it | `run.log` |
| Two agents pick the same item | The older claim wins; the other picks again | Nothing to do |

## Morning

Run `scripts/overnight-report.sh <since-time>` for what changed. Then:

1. Merge PRs labelled `red-teamed` (search `is:pr is:open label:red-teamed`), bottom up through any stacks.
2. Look at PRs and issues labelled `needs-changes`, and the new `research-needed` issues.
3. Decide the `Proposed` values and ADRs that research PRs suggest; they stay `Proposed` until a person accepts them.
4. Check for leftover `claimed` labels from agents that are no longer running.
