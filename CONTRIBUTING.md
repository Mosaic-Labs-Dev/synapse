# Contributing to Synapse

Thanks for helping. These rules keep `main` clean and the history readable for everyone who comes after us.

Short on time? Read [docs/SPRINT-HABITS.md](docs/SPRINT-HABITS.md) first (one screen).

## Workflow in one line

Issue → branch → small PR that says `Closes #N` → squash-merge → branch auto-deleted. (Tiny changes can skip the issue.)

## 1. Issues are the ticket system

Anything over ~30 minutes, or that someone else might pick up, starts as an issue, opened from one of the forms (bug, or feature/task). The form asks for severity, area and whether it blocks the critical path, and a bot turns those answers into labels and a **suggested** priority. New issues carry `status:needs-triage` until a person confirms them.

### Labels

| Group | Labels | Meaning |
|---|---|---|
| Priority | `P0` `P1` `P2` `P3` | When it must be picked up (see below) |
| Critical path | `critical-path` | Delays the demo, or someone else can't continue until it's done |
| Severity (bugs) | `sev:critical` `sev:major` `sev:minor` | How bad the breakage is |
| Type | `type:bug` `type:feature` `type:enhancement` `type:task` `type:decision-review` `type:question` `type:docs` `type:spike` `type:chore` | What kind of issue |
| Area | `area:skill` `area:mcp-server` `area:widget` `area:docs` `area:infra` | Which part of the code |
| Size | `size:S` (<1h) `size:M` (1–3h) `size:L` (>3h, split it) | Estimate |
| Status | `status:needs-triage` `status:blocked` `status:needs-info` | Only states the board doesn't show |

Anyone on the team can open an issue at any time, from any form: a bug, a new feature, an enhancement to something that works, or a **decision review** to revisit a choice that's already implemented. Label it so the title and labels alone tell people what it is. Use as many labels as are accurate (for example `type:bug` + `area:widget` + `critical-path`), and fix a label as soon as you notice it's wrong. Outside contributors can't set labels, so triage adds them.

### Priorities and response times

Severity says how bad. `critical-path` says whether it costs us time. Priority combines them:

| Priority | Rule | Sprint response time |
|---|---|---|
| **P0** | `critical-path` **and** `sev:critical`, or `main` is broken | Acknowledge within **15 minutes**; someone drops their task and fixes it now |
| **P1** | `critical-path`, or `sev:critical` | Picked up within **1 hour**, as the next task |
| **P2** | Everything planned for the sprint | Done during the sprint, in board order |
| **P3** | `sev:minor`, nice-to-haves | Backlog, after the sprint |

Outside the sprint, read the times as: P0 same day, P1 within 2 days, P2 this milestone, P3 whenever.

### Claiming an issue

We claim work with GitHub **Assignees**, not labels.

- Assign yourself before you start: `gh issue edit N --add-assignee @me`.
- Never start an issue assigned to someone else; ask them first.
- Free work: `is:open is:issue no:assignee`. Your work: `is:open assignee:@me`.
- Dropping an issue or handing it over at a shift change: unassign yourself and comment where it stands.

### Triage

- There's no triage lead. **Whoever is free triages**: each time you finish a task, before picking the next one, spend a couple of minutes on `is:open label:status:needs-triage`. Confirm or fix the priority and labels, reorder the board if needed, then remove `status:needs-triage`.
- Anyone who finds a P0 says so in the team chat straight away; don't wait for triage.
- An `size:L` issue gets split into smaller issues before anyone starts on it.
- If you're stuck for more than 30 minutes, add `status:blocked`, say what on, and pick up the next task.

## 2. Branches

Branch from an up-to-date `main`:

```
<type>/<issue-number>-<short-description>
```

Examples: `feat/12-concept-graph`, `fix/31-widget-mic-permission`, `docs/7-install-guide`. Use the same types as commits (below).

## 3. Commits: Conventional Commits

```
<type>(<optional scope>): <imperative summary, lower case, no full stop>
```

- **Types:** `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
- **Scopes:** `skill`, `mcp-server`, `widget`, `docs`, `infra`
- Breaking change: add `!` (`feat(mcp-server)!: rename tools`) and explain in the body.

Good: `feat(skill): ask for exam timetable before first session`
Bad: `updates`, `fixed stuff`, `WIP`

Commits on your branch can be messy; the **PR title** is what lands on `main`.

## 4. Pull requests

- **Title** is a Conventional Commit (a check enforces this), because it becomes the squash commit message.
- **Body** includes `Closes #N` so the issue closes on merge, or `No issue: <reason>` for tiny changes (typos, docs, config, dependency bumps). Fill in the template.
- **Small PRs, usually one issue each** (about 1 to 3 hours of work). Exceptions: the initial project skeleton, a few tiny related fixes in one PR, and no-issue tiny changes. See [docs/SPRINT-HABITS.md](docs/SPRINT-HABITS.md). Open a draft PR early if you want eyes on it.
- **Squash-merge only.** The branch is deleted on merge automatically.
- During the sprint no approval is required, so don't block on reviews, but ask a teammate to look at anything touching another area. Self-merge is fine for `docs`, `chore` and P0 fixes.
- Never commit secrets. API keys go in `.env` (git-ignored); add an `.env.example` with placeholders.

## 5. Decisions and hard-coded values

We write down why the design is the way it is, so anyone can follow it without asking around.

- **New design decision?** Add a short Architecture Decision Record in [docs/decisions/](docs/decisions/README.md), copied from the template, **in the same PR**.
- **New or changed hard-coded value?** Add or update its row in the [parameter register](docs/parameters.md) **in the same PR**, saying whether it is fixed by logic, learned per student, or still a guess.
- **Disagree with a decision?** Open a **Decision review** issue and link the ADR.

## 6. Local setup notes

- WSL: clone into your Linux home (`~/code/...`), not `/mnt/c/...`; it's much faster and avoids permission problems.
- Line endings are normalised to LF by `.gitattributes`. Also run once: `git config --global core.autocrlf input`.
