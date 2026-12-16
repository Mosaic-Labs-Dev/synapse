@AGENTS.md

## Claude Code

The rules above apply in full. These notes only cover Claude Code features.

- **Red team as a subagent.** Run both red-team steps of the issue loop (the issue, then the PR) with the `red-team` subagent ([.claude/agents/red-team.md](.claude/agents/red-team.md)) so the review starts from the diff, not from your reasoning about it. Post its table unchanged.
- **Guard hook.** [.claude/settings.json](.claude/settings.json) runs `scripts/agent-guard.mjs` before every shell command. It blocks pushes to `main`, force-pushes, history rewrites, destructive resets and merges. If it blocks you, don't work around it: stop and report.
- **Permissions.** The project settings deny reading `.env` files and the same destructive commands. Don't ask to loosen them in an unattended run.
- **Context.** Keep this file and `AGENTS.md` short. Procedures go in `docs/agents/`, read when needed.
