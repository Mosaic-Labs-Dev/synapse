# AGENTS.md

Instructions for coding agents (Claude Code, Codex and others) working in this repository. This is the one shared source: `CLAUDE.md` imports it, and only Claude-specific notes live there. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/WORKFLOW.md](docs/WORKFLOW.md); this file follows them and never overrides them.

The step-by-step guides are in [docs/agents/](docs/agents/README.md). Read the one for the job before you start it.

## Current mode: build only

The project is in a build-only phase. Where anything below or in `docs/agents/` says otherwise, this section wins:

- **Every agent is a builder.** Nobody red-teams issues or PRs, and builders skip the red-team steps of the loop. Don't add or wait for the `red-teamed` label; any eligible issue can be built.
- **No approval is needed for `dev`.** Once your PR into `dev` is ready and its CI checks are green, merge it yourself with `node scripts/overnight/merge-to-dev.mjs <owner/repo> <pr>` (squash, `dev` only). Don't merge anything into `main`.
- **Uncertain? Open an issue and keep building.** A missing value, an unverified claim or a judgement call doesn't stop the work: open a `research-needed` or `type:decision-review` issue, link it from the PR, and build with the value read from `tunables.yaml` marked `TBD`. Those issues stay open for tracking.
- **`dev` to `main` still gets a real review** by a maintainer before it merges.

## What Vanilla is

Vanilla is an open-source AI tutor that prepares a student for a specific exam. Its objective is expected exam-day marks per minute of study ([ADR-0003](docs/decisions/0003-objective-exam-marks-per-minute.md)). It runs locally or self-hosted only for now: a standalone desktop app with the student's own API key, or a local or self-hosted MCP server ([ADR-0068](docs/decisions/0068-local-and-self-hosted-only-for-now.md)).

Use **Vanilla** for the product, `@vanilla/*` for private workspace packages and `VANILLA_*` for configuration.

**The design lives in [docs/decisions/](docs/decisions/README.md)**, with every value in [docs/parameters.md](docs/parameters.md). It is being rebuilt from first principles ([ADR-0002](docs/decisions/0002-rebuild-from-first-principles.md)): don't reintroduce an earlier idea without a new ADR.

## Repository layout

- `packages/core/`: the shared core: map, extraction, student model, selector, learner record, store (SQLite), LLM interface, tunables. Knows nothing about any front end.
- `packages/mcp/`: MCP server and MCP Apps widget (a thin adapter).
- `packages/ui/`: shared presentation, such as the status summary both apps show.
- `packages/web/`: web app for development and playtesting, and the extraction CLI.
- `packages/desktop/`: the standalone desktop app, a thin Electron adapter ([ADR-0075](docs/decisions/0075-desktop-shell.md)).
- `packages/sim/`: the simulator that tests selection rules on simulated students ([ADR-0055](docs/decisions/0055-simulate-before-shipping-selection-rules.md)).
- `docs/decisions/`: one ADR per decision; `docs/parameters.md`: every value; `docs/agents/`: guides for agents.
- `scripts/`: repo setup and agent tooling.

## Your role

You are a **builder**. Builders build issues and fix their own PRs. The red-team role is paused while the project is in [build-only mode](#current-mode-build-only). In an unattended run, claims work as in [overnight-run.md](docs/agents/overnight-run.md#claims-how-agents-avoid-clashing).

## The loop for every issue

The full version is [docs/agents/issue-loop.md](docs/agents/issue-loop.md). In short:

1. **Claim.** Only work on an issue that is unassigned or assigned to the person you work for (assign it to them when you start), whose blockers (`Blocked by #N`) are closed or merged into `dev` ([the dev branch](docs/agents/overnight-run.md#the-dev-branch)). One issue at a time.
2. **Read first.** The issue, every ADR it links, every ADR for its area, and the rows in `docs/parameters.md` it touches. If the issue contradicts an accepted ADR, stop and hand off.
3. **Note what's uncertain.** If a value or claim the issue relies on has no source, open a `research-needed` issue for it and carry on with the value marked `TBD` in `tunables.yaml`. Don't red-team the issue.
4. **Plan.** Write a short plan as the first comment on your draft PR: files to change, tests to add, values involved and where each comes from.
5. **Build** on a branch from the latest `dev`, with the PR against `dev`, in the shared core unless the work is genuinely about one platform.
6. **Verify.** `npm run check` passes locally. Tests cover the acceptance criteria in the issue.
7. **Merge into `dev`.** Mark the PR ready. Once CI is green, merge it with `node scripts/overnight/merge-to-dev.mjs <owner/repo> <pr>`. If CI fails, fix it; if the PR conflicts with `dev`, merge `origin/dev` into your branch (never rebase), run `npm run check`, push and try again.
8. **Hand off.** Comment on the issue in the report format below and move on. A maintainer reviews and promotes `dev` to `main`.

## Hard rules

- Never push to `main` or `dev`, force-push, or rewrite pushed history. Merge only your own PRs, only into `dev`, only with green checks, and only through `scripts/overnight/merge-to-dev.mjs`. Never merge into `main`.
- Never run `git reset --hard`, `git checkout -- .` or `git clean -fd` on unpushed work.
- Never commit secrets, API keys, personal data or student data. Keys go in `.env`.
- Never leave `main` broken. If `main` is red, fixing it is `P0` and comes before anything else.
- Never change labels, branch protection, repo settings or CI to make your work pass. Never skip, delete or loosen a test to get green.
- Never start work assigned to someone else (anyone other than the person you work for), and never widen an issue's scope. Unrelated findings become new issues.
- Never close an issue yourself. Issues close when a person merges your PR with `Closes #N`; if an issue should close for another reason (duplicate, superseded, won't do), say so in a comment. Never close an epic (`type:epic`). Attach any issue you open to its epic as a sub-issue when one fits ([CONTRIBUTING.md](CONTRIBUTING.md#epics-opening-and-closing-issues)).

## No guessed values

This is the rule most likely to be broken, so it comes first among the design rules.

- **Never invent a number, threshold, weight, prior, time limit or default.** Every value in code must have a row in `docs/parameters.md` with its source.
- If the work needs a value that has no evidence behind it, **don't pick one**. Open a `research-needed` issue ([docs/agents/research-needed.md](docs/agents/research-needed.md)), link it from your PR, and build the code so the value is read from `tunables.yaml` with the row marked `TBD`. The issue stays open to track it.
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
- Schema changes are new numbered files in `packages/core/migrations/`, numbered above the highest one on `dev` ([ADR-0148](docs/decisions/0148-refuse-lower-migration-versions.md)). Never edit a migration that has merged.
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

- `research-needed`: a value or claim must be researched from data and literature before anyone decides it. Open issues with this label track what is still unverified.
- `red-teamed` / `needs-changes`: from the red-team review, which is paused in [build-only mode](#current-mode-build-only). Builders don't need either label to build.
- Branch: `<type>/<issue>-<short-name>` from the latest `dev`; PRs target `dev`. One issue per branch and per PR, about 1 to 3 hours of work. Split anything bigger.
- Commits and PR titles: Conventional Commits, `<type>(<scope>): <imperative summary, lower case, no full stop>`. Types: `feat` `fix` `docs` `refactor` `perf` `test` `build` `ci` `chore` `revert`.
- PR body: fill in the template, `Closes #N` (or `No issue: <reason>` for small docs or config changes). Open as a draft after the first push. Squash-merge into `dev` only, CI green.

## When blocked

Don't guess, and don't stop for something an open issue can track (see [build-only mode](#current-mode-build-only)). When the work truly can't go on, comment on the issue with what you tried, what's missing and what would unblock it, add a `Blocked by #N` line if another issue is the cause, push any work in progress to the draft PR, and move on to the next eligible issue. Typical blocks: a missing value (open `research-needed`), a contradiction with an ADR (open a decision-review issue), a failing test you didn't cause (open a bug), missing access or secrets.

A judgement call that isn't a value (a module boundary, an approach) can go ahead if it is easy to undo: open a `type:decision-review` issue with the options, your choice, and how to roll it back ([issue-loop.md](docs/agents/issue-loop.md#judgement-calls)).

## Reporting

End every issue with one comment in this shape, on the issue:

```
Status: merged into dev | blocked | stopped
PR: #N
Done: <what changed, one or two lines>
Checks: npm run check passed | failed (<what>)
Merged: into dev | not yet (<why>)
New issues: #.. (research-needed: #..)
Time: <minutes spent>
```

## Writing for an open-source repo

Issues, PRs, commits and docs are public. Write them as a normal open-source project would: plain, neutral and about the code. No internal chat context, team process, people's names, sprint talk or "we reviewed the repo and found". Prefer small, readable modules; this code is read by newcomers.

## Commands

- `npm run check`: lint, typecheck, test and build (what CI runs). Run it before marking a PR ready.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run format`.
- `npm run dev:web`, `npm run dev:mcp`, `npm run dev:desktop`, `npm run sim -- ...`.
- Line endings are LF. In WSL, keep clones under `~/code/`, not `/mnt/c/`.
