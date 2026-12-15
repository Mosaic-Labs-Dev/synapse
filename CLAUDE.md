# CLAUDE.md

> Draft: this file will be rewritten as the product and codebase settle.

Guidance for Claude (and other coding agents) working in this repository. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/SPRINT-HABITS.md](docs/SPRINT-HABITS.md); this file follows them and never overrides them.

## What Synapse is

Synapse is an open-source AI tutor that runs a student's learning for them. It is shipped as two parts:

- **The tutor skill** (`area:skill`): prompts, concept files and the learner record that drive a session. The core loop is **not finalised yet**; the current working idea is pre-question, then content reveal, then a mandatory **Feynman explain-back gate** before the student moves on, followed by interleaving and spaced review. Check the latest issues and docs before building on it.
- **The MCP app** (`area:mcp-server`, `area:widget`): an MCP server exposing the tutor's tools, plus a widget UI that renders the tutor screen inside an AI chat client that supports MCP apps (Claude and ChatGPT).

Design principles that settle disputes:
1. Every feature must make the student **produce** something (predict, explain, apply), never just receive an answer.
2. Transfer to new problems is the win condition, not recall.
3. The Feynman gate is on the critical path; prefer work that strengthens it.
4. Keep scope narrow: one subject and one exam format done properly beats breadth.

## Repository layout

- `packages/core/`: the shared core library: map, learner record, question queue, tunables (`tunables.yaml`), the LLM interface and the learning logic. Knows nothing about any front end.
- `packages/web/`: minimal web app for development and playtesting
- `packages/mcp/`: MCP server and MCP Apps widget
- `docs/`: guides, including `SPRINT-HABITS.md`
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

## Conventions for code and files
- Line endings are LF (`.gitattributes`). In WSL, keep clones under `~/code/`, not `/mnt/c/`.
- Update the README or docs in the same PR when behaviour changes.
- Prefer small, readable modules over clever abstractions; this is open source and will be read by newcomers.
<!-- Add build, test and lint commands here once the skeleton exists. -->
