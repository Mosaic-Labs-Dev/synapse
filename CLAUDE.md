# CLAUDE.md

> Draft: this file will be rewritten as the product and codebase settle.

Guidance for Claude (and other coding agents) working in this repository. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/SPRINT-HABITS.md](docs/SPRINT-HABITS.md); this file follows them and never overrides them.

## What Synapse is

Synapse is an open-source AI tutor that runs a student's learning for them. It is shipped as two parts:

- **The tutor skill** (`area:skill`): prompts, concept files and the learner record that drive a session. The core loop is **not finalised yet**. The design and its reasoning live in [docs/decisions/](docs/decisions/README.md); read them before building on it. (The earlier mandatory Feynman explain-back gate is superseded by [ADR-0004](docs/decisions/0004-evidence-based-methods.md).)
- **The MCP app** (`area:mcp-server`, `area:widget`): an MCP server exposing the tutor's tools, plus a widget UI that renders the tutor screen inside an AI chat client that supports MCP apps (Claude and ChatGPT).

Design principles that settle disputes:
1. Students **attempt before they are shown** (predict, explain, apply), except when teaching is the best next step. Worked examples for new or shaky material are the clearest case ([ADR-0004](docs/decisions/0004-evidence-based-methods.md), [ADR-0008](docs/decisions/0008-architecture-map-loop-calendar.md)).
2. Transfer to new problems is the win condition, not recall.
3. Optimise expected exam-day marks per minute of study ([ADR-0003](docs/decisions/0003-objective-exam-marks-per-minute.md)), using methods with robust evidence ([ADR-0004](docs/decisions/0004-evidence-based-methods.md)). The Feynman gate is no longer a gate; self-explanation is one tool among several.
4. Keep scope narrow: one subject and one exam format done properly beats breadth.

## Repository layout

<!-- Update this section as the skeleton lands. -->
- `skill/`: the tutor skill (planned)
- `mcp-server/`: MCP server and widget (planned)
- `docs/`: guides, including `SPRINT-HABITS.md`
- `docs/decisions/`: one Architecture Decision Record (ADR) per design decision, with an index that tells the story
- `docs/parameters.md`: register of every value in the design, and whether it is learned or a guess
- `scripts/`: repo setup (`setup-labels.sh`, `setup-repo-settings.sh`)
- `.github/`: issue forms, PR template, CODEOWNERS, workflows (PR-title check, issue auto-labelling)

## How to work here

### Issues first
- Anything over ~30 minutes, or that someone else might pick up, needs an issue. Tiny changes (typos, docs, config, dependency bumps) can skip it.
- Only work on an issue that is assigned to the person you're working for. Never start an issue assigned to someone else.
- Pick work in priority order: `P0`, then `P1`/`critical-path`, then `P2`. `P3` is post-sprint backlog.
- When opening an issue, use the matching form and label it accurately: one `type:`, one `area:`, a `size:`, `sev:` for bugs, and `critical-path` if it blocks the demo or someone else. Split any `size:L` before starting.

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

### Decisions and hard-coded values
- Any new design decision needs an ADR in `docs/decisions/` (copy `0000-template.md`), **in the same PR**.
- Any new or changed hard-coded value needs a row in `docs/parameters.md`, **in the same PR**. Prefer values learned from the student's own data; where that isn't possible, say so in the row.
- Cite sources with a DOI or link. Mark anything you couldn't verify as **unverified**. Never present a guess as evidence.
- Don't change an accepted ADR's decision; write a new ADR that supersedes it.

## Conventions for code and files
- Line endings are LF (`.gitattributes`). In WSL, keep clones under `~/code/`, not `/mnt/c/`.
- Update the README or docs in the same PR when behaviour changes.
- Prefer small, readable modules over clever abstractions; this is open source and will be read by newcomers.
<!-- Add build, test and lint commands here once the skeleton exists. -->
