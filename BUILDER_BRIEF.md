# Brief: build issue #788

Read issue #788 (`gh issue view 788 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

Second half of #788. The gates are merged: ADR-0157, `packages/core/src/selector/stretch.ts` (`stretchGateOpen`, `pickStretchPart`), source tier on stretch parts (migration 0079), tunables C112-C114 (TBD) and C109 (stretch frequency, TBD). Nothing calls `pickStretchPart` yet.

Build: call it from the study loop used by chat (`study_next`, `packages/core/src/chat-study.ts`) and the web app (shared core path), following ADR-0157 and ADR-0152. When C109 is unset or 0, or a gate's tunable is TBD, behaviour must be exactly as today (prove with a test that the picked sequence is unchanged). When a stretch part is served, show it as an ordinary question (tell the student it is likely beyond the syllabus, per ADR-0152's flag), mark it and store the mark like any other answer, and keep it out of syllabus progress figures if ADR-0157 says so. Tests with synthetic tunable overrides that switch the gates on (state in the test that these are synthetic inputs, not proposed values).

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
