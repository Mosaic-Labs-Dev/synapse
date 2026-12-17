@AGENTS.md

## Claude Code

The rules above apply in full. These notes only cover Claude Code features.

- **Red team paused.** The project is in build-only mode (see `AGENTS.md`), so don't run the `red-team` subagent.
- **Guard hook.** [.claude/settings.json](.claude/settings.json) runs `scripts/agent-guard.mjs` before every shell command. It blocks pushes to `main`, force-pushes, history rewrites, destructive resets and merges other than through `scripts/overnight/merge-to-dev.mjs`. If it blocks you, don't work around it: stop and report.
- **Permissions.** The project settings deny reading `.env` files and the same destructive commands. Don't ask to loosen them in an unattended run.
- **Context.** Keep this file and `AGENTS.md` short. Procedures go in `docs/agents/`, read when needed.
