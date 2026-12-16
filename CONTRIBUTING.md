# Contributing to Synapse

Thanks for your interest in Synapse. This guide covers how to report problems, propose changes and get a pull request merged.

By taking part, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). To report a security problem, see [SECURITY.md](SECURITY.md) instead of opening an issue.

## Ways to help

- **Report a bug** or **ask a question** with the [issue forms](https://github.com/Mosaic-Labs-Dev/synapse/issues/new/choose).
- **Pick up an issue.** Look for [`good first issue`](https://github.com/Mosaic-Labs-Dev/synapse/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22) or [`help wanted`](https://github.com/Mosaic-Labs-Dev/synapse/issues?q=is%3Aopen+is%3Aissue+label%3A%22help+wanted%22). Comment on it first so nobody else starts the same work.
- **Challenge a design decision.** The design is recorded in [docs/decisions/](docs/decisions/README.md). If you think one is wrong, open a **Decision review** issue that links the record.
- **Improve the docs.** Typos and unclear wording can go straight to a pull request.

## Getting set up

Follow [Getting started](README.md#getting-started) in the README. Before you open a pull request, run:

```bash
npm run check   # lint, typecheck, test and build: the same as CI
```

## Workflow

Issue → branch → small pull request → squash-merge.

- **When you need an issue first:** for anything over about 30 minutes, or anything someone else might also pick up. Docs fixes and small changes (typos, config, dependency bumps) can go straight to a pull request.
- **Branch names:** `<type>/<issue-number>-<short-description>`, for example `feat/12-concept-graph` or `fix/31-widget-mic-permission`. Use the commit types below.
- **One issue per pull request,** about 1 to 3 hours of work. Found something else along the way? Open a separate issue.

[docs/WORKFLOW.md](docs/WORKFLOW.md) has more on keeping pull requests small, resolving merge conflicts and not losing work.

## Commits: Conventional Commits

```
<type>(<optional scope>): <imperative summary, lower case, no full stop>
```

- **Types:** `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
- **Scopes:** the area, as in [AGENTS.md](AGENTS.md#labels-branches-and-commits): `extraction`, `student-model`, `selector`, `questions`, `marking`, `simulator`, `database`, `apps`, `docs`, `infra`
- **Breaking change:** add `!` (`feat(apps)!: rename tools`) and explain in the body.

Good: `feat(selector): ask for exam timetable before first session`. Bad: `updates`, `fixed stuff`, `WIP`.

Commits on your branch can be messy. Pull requests are squash-merged, so the **pull request title** is what lands on `main`.

## Pull requests

- The **title** is a Conventional Commit. A check enforces this.
- The **body** fills in the template and says `Closes #N`, or `No issue: <reason>` for small changes.
- **Open a draft early** if you'd like feedback before it's finished.
- **Squash-merge only.** The branch is deleted after merge.
- **Never commit secrets.** API keys go in `.env`, which git ignores. Keep `.env.example` up to date with placeholders.

## Design decisions and hard-coded values

We write down why the design is the way it is, so anyone can follow it without asking around.

- **New design decision?** Add a short Architecture Decision Record in [docs/decisions/](docs/decisions/README.md), copied from the template, in the same pull request.
- **New or changed hard-coded value?** Add or update its row in the [parameter register](docs/parameters.md) in the same pull request, saying whether it is fixed by logic, learned per student, or still a guess.
- **Cite sources** with a DOI or link, and mark anything you couldn't verify as unverified.

## Labels and triage

Maintainers label new issues. You don't need to set labels yourself.

| Group | Labels | Meaning |
|---|---|---|
| Priority | `P0` `P1` `P2` `P3` | How urgent it is (see below) |
| Critical path | `critical-path` | Other planned work can't continue until it's done |
| Severity (bugs) | `sev:critical` `sev:major` `sev:minor` | How bad the breakage is |
| Type | `type:bug` `type:feature` `type:enhancement` `type:task` `type:decision-review` `type:question` `type:docs` `type:spike` `type:chore` | What kind of issue |
| Area | `area:extraction` `area:student-model` `area:selector` `area:question-generation` `area:marking` `area:simulator` `area:database` `area:apps` `area:docs` `area:infra` | Which part of the project |
| Research | `research-needed` | A value or claim needs evidence from data or the literature before it is decided |
| Review | `red-teamed` | The issue or pull request passed a red-team review: every value and claim has a source |
| Size | `size:S` (under 1h) `size:M` (1 to 3h) `size:L` (over 3h, to be split) | Estimate |
| Status | `status:needs-triage` `status:blocked` `status:needs-info` | States the project board doesn't show |
| Newcomers | `good first issue` `help wanted` | Good places to start |

Priority combines severity and the critical path:

| Priority | Rule |
|---|---|
| **P0** | `critical-path` and `sev:critical`, or `main` is broken. Fixed first. |
| **P1** | `critical-path`, or `sev:critical` |
| **P2** | Planned work |
| **P3** | `sev:minor` and nice-to-haves |

New issues get a suggested priority from the form and keep `status:needs-triage` until a maintainer confirms it. Work is claimed through **Assignees**: please don't start an issue that's assigned to someone else.

## Local setup notes

- **Windows (WSL):** clone into your Linux home (`~/code/...`), not `/mnt/c/...`. It's much faster and avoids permission problems.
- **Line endings** are normalised to LF by `.gitattributes`. On Windows, also run `git config --global core.autocrlf input` once.
