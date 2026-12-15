# CLAUDE.md

Guidance for Claude (and other coding agents) working in this repository. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/WORKFLOW.md](docs/WORKFLOW.md); this file follows them and never overrides them.

## What Synapse is

Synapse is an open-source AI tutor that prepares a student for a specific exam. Its objective is expected exam-day marks per minute of study ([ADR-0003](docs/decisions/0003-objective-exam-marks-per-minute.md)). It runs locally by default, as a standalone desktop app with the student's own API key or as an MCP server with a widget in Claude Desktop and Claude Code, with a hosted server for clients that can't reach a local one, such as claude.ai and ChatGPT ([ADR-0062](docs/decisions/0062-local-by-default-hosted-option.md)).

**The design is being rebuilt from first principles** ([ADR-0002](docs/decisions/0002-rebuild-from-first-principles.md)). Earlier notes, loops and design principles were dropped. The design lives only in [docs/decisions/](docs/decisions/README.md), with every value in [docs/parameters.md](docs/parameters.md). Read them before building anything, and don't reintroduce an earlier idea without a new ADR.

## Repository layout

- `packages/core/`: the shared core library: map, learner record, question queue, tunables (`tunables.yaml`), the LLM interface and the learning logic. Knows nothing about any front end.
- `packages/web/`: minimal web app for development and playtesting
- `packages/mcp/`: MCP server and MCP Apps widget
- `docs/`: guides, including `WORKFLOW.md`
- `docs/decisions/`: one Architecture Decision Record (ADR) per design decision, with an index that tells the story
- `docs/parameters.md`: register of every value in the design, and whether it is learned or a guess
- `scripts/`: repo setup (`setup-labels.sh`, `setup-repo-settings.sh`)
- `.github/`: issue forms, PR template, CODEOWNERS, workflows (PR-title check, issue auto-labelling)

## How to work here

### Issues first
- Anything over ~30 minutes, or that someone else might pick up, needs an issue. Docs fixes and small changes (typos, config, dependency bumps) skip it and go straight to a PR with `No issue: <reason>`.
- Only work on an issue that is assigned to the person you're working for. Never start an issue assigned to someone else.
- Pick work in priority order: `P0`, then `P1`/`critical-path`, then `P2`. `P3` is backlog.
- When opening an issue, use the matching form and label it accurately: one `type:`, one `area:`, a `size:`, `sev:` for bugs, and `critical-path` if it blocks other planned work. Split any `size:L` before starting.

### Branches
- Branch from a freshly pulled `main`: `<type>/<issue-number>-<short-description>`, e.g. `feat/12-concept-graph`.
- One issue per branch. After a PR merges, start the next branch from fresh `main`; don't reuse the old one.

### Commits: Conventional Commits
`<type>(<scope>): <imperative summary, lower case, no full stop>`
- Types: `feat` `fix` `docs` `refactor` `perf` `test` `build` `ci` `chore` `revert`
- Scopes: `skill` `mcp-server` `widget` `docs` `infra`
- Breaking change: `feat(mcp-server)!: ...` with an explanation in the body.
- WIP commits on a branch are fine; the PR title is what lands on `main`.

### Pull requests
- Small: usually one issue, about 1 to 3 hours of work. Unrelated findings become a new issue, not extra scope.
- Title is a Conventional Commit (CI enforces it); it becomes the squash commit on `main`.
- Body fills in the template and says `Closes #N`, or `No issue: <reason>` for tiny changes.
- Open as a draft early; mark ready when tested locally.
- **Squash-merge only.** Branches auto-delete on merge.

## Hard rules
- Never push directly to `main`, force-push, or rewrite pushed history.
- Never run `git reset --hard`, `git checkout -- .` or `git clean -fd` on unpushed work. Stash or commit to a new branch first.
- Never commit secrets, API keys or personal/student data. Keys go in `.env` (git-ignored); keep `.env.example` updated with placeholders.
- Never leave `main` broken. If a merge breaks it, fixing it is `P0`.
- Don't change labels, branch protection or repo settings without being asked.

### Build once for both apps
- The standalone desktop app and the MCP app must share as much as possible ([ADR-0064](docs/decisions/0064-share-everything-thin-platform-adapters.md)). Learning logic, extraction, the learner record and storage go in the shared core; question and teaching screens go in the shared UI components.
- Each platform is a thin adapter: the MCP app adds MCP tools and the batch-and-wake cycle; the standalone app adds a window shell, its own model loop with the student's key, and settings.
- A feature built for one app goes in the shared code unless it is genuinely about one platform. If it can't be shared, say why in the PR.

### Decisions and hard-coded values
- Any new design decision needs an ADR in `docs/decisions/` (copy `0000-template.md`), **in the same PR**.
- Any new or changed hard-coded value needs a row in `docs/parameters.md`, **in the same PR**. Prefer values learned from the student's own data; where that isn't possible, say so in the row.
- Cite sources with a DOI or link. Mark anything you couldn't verify as **unverified**. Never present a guess as evidence.
- Don't change an accepted ADR's decision; write a new ADR that supersedes it.

## Conventions for code and files
- Line endings are LF (`.gitattributes`). In WSL, keep clones under `~/code/`, not `/mnt/c/`.
- Update the README or docs in the same PR when behaviour changes.
- Prefer small, readable modules over clever abstractions; this is open source and will be read by newcomers.

## Commands

- `npm run check`: lint, typecheck, test and build (what CI runs). Run it before opening a PR.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`: the parts on their own. `npm run format` fixes formatting.
- `npm run dev:web` and `npm run dev:mcp`: run the web app and the MCP server locally (see the README).
