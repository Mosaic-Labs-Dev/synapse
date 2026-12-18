# Brief: build issue #142

Read issue #142 (`gh issue view 142 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

DECISION (maintainer, 18 Dec): remove the old `ask_question` chat tool so `study_next` is the one way to study in chat. In `packages/mcp/src/tutor-tools.ts` remove `ask_question` and any tool that only exists to serve it (check `record_answer` and `get_learner_record`: keep anything `study_next` or other tools still need). Update `TUTOR_INSTRUCTIONS`, server instructions, tool descriptions, README tool table and docs so nothing points at the removed tool and "quiz me" goes to `study_next` (and to `build_course` / `list_courses` when there is no course). Existing stored data from the old tool must stay readable; do not delete tables or rows. Tests: the tool list no longer has `ask_question`; instructions never mention it; study_next still records the answer before selecting (first question, same item winning again, final answer without another question).

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
