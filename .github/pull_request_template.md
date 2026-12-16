<!-- Title must be a Conventional Commit, e.g. "feat(mcp-server): add get_next_question tool".
     It becomes the commit message on main when squash-merged. -->

## What and why

<!-- One or two sentences. Link the decision or issue rather than repeating it. -->

<!-- Usually one issue per PR. Use one of these lines:
     Closes #N            (add more "Closes" lines for a batch of tiny related fixes)
     No issue: <reason>   (typos, docs, config, dependency bumps) -->
Closes #

## How to test

1. 

## Screenshots

<!-- For UI or widget changes. Delete if not relevant. -->

## Checklist

- [ ] Title follows Conventional Commits
- [ ] Focused: one issue (or a few tiny related fixes); unrelated work gets its own PR
- [ ] Tested locally
- [ ] Docs or README updated if behaviour changed
- [ ] New design decision has an ADR, and new or changed hard-coded values are in `docs/parameters.md`
- [ ] Every new value and claim has a source, or a linked `research-needed` issue
- [ ] Red-team table posted on this PR ([how](docs/agents/red-team.md)), with no unsupported rows
- [ ] No secrets, API keys or personal data committed
