# Guides for coding agents

These guides back up [AGENTS.md](../../AGENTS.md). AGENTS.md holds the rules every agent loads at the start of a session; these hold the procedures, read when the job needs them.

| Guide | Read it when |
|---|---|
| [issue-loop.md](issue-loop.md) | Starting, working on or handing off any issue |
| [red-team.md](red-team.md) | Reviewing an issue before building it, or a diff before a PR is marked ready |
| [research-needed.md](research-needed.md) | A value or claim has no evidence behind it |
| [overnight-run.md](overnight-run.md) | Running issues unattended, for example overnight |

## Why one shared file

Claude Code and Codex both read `AGENTS.md`. Codex reads it natively, walking from the repository root down to the working directory. Claude Code reads `CLAUDE.md` first and reads `AGENTS.md` only when no `CLAUDE.md` exists, so `CLAUDE.md` here is a one-line `@AGENTS.md` import plus a few Claude-only notes. The rules exist once and can't drift apart. A symlink would also work, but checks out as a plain text file on Windows clones without `core.symlinks`, so the import is safer.

Sources: [Claude Code memory docs, "AGENTS.md" and "Share one file with other coding tools"](https://code.claude.com/docs/en/memory); [Codex, custom instructions with AGENTS.md](https://developers.openai.com/codex/guides/agents-md).

## Tool-specific files

| File | Used by | Does |
|---|---|---|
| `CLAUDE.md` | Claude Code | Imports `AGENTS.md`, adds Claude-only notes |
| `.claude/settings.json` | Claude Code | Permission denies and the guard hook |
| `.claude/agents/red-team.md` | Claude Code | The red-team reviewer as a subagent |
| `.codex/hooks.json` | Codex | The same guard hook (Codex asks you to trust project hooks once, with `/hooks`) |
| `scripts/agent-guard.mjs` | Both | Blocks pushes to `main`, force-pushes, history rewrites, destructive resets and merges |
| `scripts/overnight/` | People | Start, revive and feed an unattended run |
| `scripts/overnight-report.sh` | People | Morning summary of what an unattended run did |

Keep `AGENTS.md` short (Claude Code's docs suggest under 200 lines per instruction file; Codex stops reading project instructions at 32 KiB by default). Put detail here instead.
