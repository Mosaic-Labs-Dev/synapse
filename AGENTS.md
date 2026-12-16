# AGENTS.md

Instructions for coding agents (Claude Code, Codex and others) working in this repository. This is the one shared source: `CLAUDE.md` imports it, and only Claude-specific notes live there. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/WORKFLOW.md](docs/WORKFLOW.md); this file follows them and never overrides them.

The step-by-step guides are in [docs/agents/](docs/agents/README.md). Read the one for the job before you start it.

## What Synapse is

Synapse is an open-source AI tutor that prepares a student for a specific exam. Its objective is expected exam-day marks per minute of study ([ADR-0003](docs/decisions/0003-objective-exam-marks-per-minute.md)). It runs locally or self-hosted only for now: a standalone desktop app with the student's own API key, or a local or self-hosted MCP server ([ADR-0068](docs/decisions/0068-local-and-self-hosted-only-for-now.md)).

**Name:** the product is being renamed to **Vanilla**. Until a rename issue lands, keep using "Synapse" in code, package names and docs, and don't rename anything on your own.

**The design lives in [docs/decisions/](docs/decisions/README.md)**, with every value in [docs/parameters.md](docs/parameters.md). It is being rebuilt from first principles ([ADR-0002](docs/decisions/0002-rebuild-from-first-principles.md)): don't reintroduce an earlier idea without a new ADR.

## Repository layout

- `packages/core/`: the shared core: map, extraction, student model, selector, learner record, store (SQLite), LLM interface, tunables. Knows nothing about any front end.
- `packages/mcp/`: MCP server and MCP Apps widget (a thin adapter).
- `packages/web/`: web app for development and playtesting, and the extraction CLI.
- `packages/sim/`: the simulator that tests selection rules on simulated students ([ADR-0055](docs/decisions/0055-simulate-before-shipping-selection-rules.md)).
- `docs/decisions/`: one ADR per decision; `docs/parameters.md`: every value; `docs/agents/`: guides for agents.
- `scripts/`: repo setup and agent tooling.

## Your role

You are a **builder** unless whoever started you said you are a **red team**. Builders build issues and fix PRs sent back to them; red teams only review issues and PRs and never build. In an unattended run, roles and claims work as in [overnight-run.md](docs/agents/overnight-run.md#roles).

## The loop for every issue

The full version is [docs/agents/issue-loop.md](docs/agents/issue-loop.md). In short:

1. **Claim.** Only work on an issue that is unassigned or assigned to the person you work for (assign it to them when you start), whose blockers (`Blocked by #N`) are closed or merged into `dev` ([the dev branch](docs/agents/overnight-run.md#the-dev-branch)). One issue at a time.
2. **Read first.** The issue, every ADR it links, every ADR for its area, and the rows in `docs/parameters.md` it touches. If the issue contradicts an accepted ADR, stop and hand off.
3. **Red-team the issue.** Before planning, check the issue's own values, claims and assumptions, as deeply as the stakes call for ([red-team.md](docs/agents/red-team.md#red-teaming-an-issue)) and post the table on the issue. Unsupported rows get fixed in the issue text or ticketed as `research-needed`; build only when none are left. When red-team agents are running ([overnight-run.md](docs/agents/overnight-run.md#roles)), they do this step and builders only build issues labelled `red-teamed`.
4. **Plan.** Write a short plan as the first comment on your draft PR: files to change, tests to add, values involved and where each comes from.
5. **Build** on a branch from the latest `dev`, with the PR against `dev`, in the shared core unless the work is genuinely about one platform.
6. **Verify.** `npm run check` passes locally. Tests cover the acceptance criteria in the issue.
7. **Red-team the PR.** Run the review in [docs/agents/red-team.md](docs/agents/red-team.md) on your own diff and post its table on the PR. Fix or ticket every finding. When red-team agents are running, they do this once you mark the PR ready.
8. **Hand off.** Mark the PR ready, comment on the issue in the report format below, and stop. Don't merge your own PR: once the red team passes it, the runner merges it into `dev`, and a maintainer promotes `dev` to `main`.

## Hard rules

- Never push to `main` or `dev`, force-push, or rewrite pushed history. Never merge a PR yourself unless the person you work for told you to merge that PR; overnight, only `scripts/overnight/merge-to-dev.mjs` merges, and only PRs into `dev` that another account approved and that have green checks.
- Never run `git reset --hard`, `git checkout -- .` or `git clean -fd` on unpushed work.
- Never commit secrets, API keys, personal data or student data. Keys go in `.env`.
- Never leave `main` broken. If `main` is red, fixing it is `P0` and comes before anything else.
- Never change labels, branch protection, repo settings or CI to make your work pass. Never skip, delete or loosen a test to get green.
- Never start work assigned to someone else (anyone other than the person you work for), and never widen an issue's scope. Unrelated findings become new issues.
- Never close an issue yourself. Issues close when a person merges your PR with `Closes #N`; if an issue should close for another reason (duplicate, superseded, won't do), say so in a comment. Never close an epic (`type:epic`). Attach any issue you open to its epic as a sub-issue when one fits ([CONTRIBUTING.md](CONTRIBUTING.md#epics-opening-and-closing-issues)).

## No guessed values

This is the rule most likely to be broken, so it comes first among the design rules.

- **Never invent a number, threshold, weight, prior, time limit or default.** Every value in code must have a row in `docs/parameters.md` with its source.
- If the work needs a value that has no evidence behind it, **don't pick one**. Open a `research-needed` issue ([docs/agents/research-needed.md](docs/agents/research-needed.md)), link it from your PR, and either stop or build the code so the value is read from `tunables.yaml` with the row marked `TBD`, whichever the issue allows.
- Prefer values that **emerge from data**: learned per student, fitted from real data, or derived from the maths. A value chosen by judgement is labelled "team judgement, unverified" and has a research issue.
- **Every ADR change links its evidence:** a DOI or URL for each claim. Mark what you couldn't check as **unverified**. Never present a guess as evidence.
- Don't change an accepted ADR's decision; write a new ADR that supersedes it. New decisions and new values go in the **same PR** as the code.

## Build once for both apps

- The standalone app and the MCP app share the core and the UI components ([ADR-0064](docs/decisions/0064-share-everything-thin-platform-adapters.md)). Building a feature for one should make the other nearly free.
- Learning logic, extraction, the learner record and storage go in `packages/core`. Question and teaching screens go in shared UI components.
- Platform code is a thin adapter: MCP tools and the batch-and-wake cycle for the MCP app; window shell, own model loop and settings for the standalone app. If something can't be shared, the PR says why.

## Local-first and SQLite

- Local or self-hosted only. No hosted service, accounts, telemetry or calls to our own servers ([ADR-0068](docs/decisions/0068-local-and-self-hosted-only-for-now.md)). LLM calls use the student's own model or key ([ADR-0016](docs/decisions/0016-extraction-on-students-own-model.md)).
- One SQLite file for everything, through the shared store code ([ADR-0069](docs/decisions/0069-sqlite-store-portable-to-postgres.md), [ADR-0070](docs/decisions/0070-node-sqlite-library.md)): UUIDv7 IDs, `learner_id` and UTC timestamps on every row, `STRICT` tables with portable types, no `rowid` or `AUTOINCREMENT`.
- Schema changes are new numbered files in `packages/core/migrations/`. Never edit a migration that has merged.
- Each student's data stays theirs; nothing is pooled across students ([ADR-0006](docs/decisions/0006-per-student-data-only.md)).

## Labels, branches and commits

- **Area labels** (one per issue) and matching commit scopes:

  | Area label | Scope | Covers |
  |---|---|---|
  | `area:extraction` | `extraction` | Building the map from uploads |
  | `area:student-model` | `student-model` | Ability, uncertainty, forgetting |
  | `area:selector` | `selector` | Choosing the next item and format, pacing |
  | `area:question-generation` | `questions` | Generating questions and lessons |
  | `area:marking` | `marking` | Marking answers and updating from them |
  | `area:simulator` | `simulator` | `packages/sim` |
  | `area:database` | `database` | Store, migrations |
  | `area:apps` | `apps` | MCP server, widget, standalone app, shared UI |
  | `area:docs` / `area:infra` | `docs` / `infra` | Docs, ADRs; CI, build, repo setup |

- `research-needed`: a value or claim must be researched from data and literature before anyone decides it. Its findings land in a PR, so they are red-teamed like any other change.
- Any issue can be red-teamed, including epics, decisions and questions that agents don't build: comment with findings, open `research-needed` issues for gaps, and don't edit issues people own. You decide how deep to go from what is at stake, and do deep research when it matters ([how deep to go](docs/agents/red-team.md#how-deep-to-go)).
- `red-teamed`: an issue or PR passed its red-team review with no unsupported rows. Agents add it; anyone removes it when the issue or PR changes materially.
- Branch: `<type>/<issue>-<short-name>` from the latest `dev`; PRs target `dev`. One issue per branch and per PR, about 1 to 3 hours of work. Split anything bigger.
- Commits and PR titles: Conventional Commits, `<type>(<scope>): <imperative summary, lower case, no full stop>`. Types: `feat` `fix` `docs` `refactor` `perf` `test` `build` `ci` `chore` `revert`.
- PR body: fill in the template, `Closes #N` (or `No issue: <reason>` for small docs or config changes). Open as a draft after the first push. Squash-merge only, CI green.

## When blocked

Stop rather than guess. Comment on the issue with what you tried, what's missing and what would unblock it, add a `Blocked by #N` line if another issue is the cause, push any work in progress to the draft PR, and move on to the next eligible issue. Typical blocks: a missing value (open `research-needed`), a contradiction with an ADR (open a decision-review issue), a failing test you didn't cause (open a bug), missing access or secrets.

A judgement call that isn't a value (a module boundary, an approach) can go ahead if it is easy to undo: open a `type:decision-review` issue with the options, your choice, and how to roll it back ([issue-loop.md](docs/agents/issue-loop.md#judgement-calls)).

## Reporting

End every issue with one comment in this shape, on the issue:

```
Status: ready for review | blocked | stopped
PR: #N
Done: <what changed, one or two lines>
Checks: npm run check passed | failed (<what>)
Red team: <n> findings, <n> fixed, <n> ticketed (#..)
New issues: #.. (research-needed: #..)
Time: <minutes spent>
```

## Writing for an open-source repo

Issues, PRs, commits and docs are public. Write them as a normal open-source project would: plain, neutral and about the code. No internal chat context, team process, people's names, sprint talk or "we reviewed the repo and found". Prefer small, readable modules; this code is read by newcomers.

## Commands

- `npm run check`: lint, typecheck, test and build (what CI runs). Run it before marking a PR ready.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run format`.
- `npm run dev:web`, `npm run dev:mcp`, `npm run sim -- ...`.
- Line endings are LF. In WSL, keep clones under `~/code/`, not `/mnt/c/`.
