# Brief: build issue #788

Read issue #788 (`gh issue view 788 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

MAINTAINER DECISION (18 Dec), write it up as a new ADR (next free number) building on ADR-0152 (off-syllabus parts kept and flagged):
- Stretch questions are exam parts or questions outside the syllabus map. Their SOURCE decides how they are offered:
  - Tier A: the course's own past papers, specimen papers and examiner reports, plus course or teacher-written questions (problem sets, supervisions, mocks). Treated like any other question in selection, with ONE extra rule: every prerequisite topic they build on must have confidence at or above a "stretch prerequisite" bar. That bar is a NEW tunable, set a bit higher than the normal prerequisite bar used for other topics but below mastery. Value TBD from research (link #821 or open a research-needed issue for it); while TBD, Tier A stretch is not offered. NOT gated on mastery.
  - Tier B: reading-list textbooks and questions from anywhere else. Offered only once ALL main syllabus content is mastered and stable.
  - AI-generated or unsourced questions are never a stretch source.
- Add the mastery threshold tunable (research issue #821): the confidence and stability level at which a topic counts as mastered. Value TBD; while TBD nothing counts as mastered, so no Tier B stretch. It is a gating and reporting label only and must NOT change how selection scores or serves questions (mastered topics can still be served). One shared core function for the mastery check so it can be adapted as algorithms change.
- Existing C109 (stretch frequency/weight, TBD, #789) still applies; while unset or 0 stretch is off.

Build: wire `pickStretchPart` (packages/core/src/selector/practice-pick.ts) into the study loop for chat (study_next) and web, applying these gates; record the source tier on stretch parts (past papers are Tier A; add a field via a new migration if needed); store marks for stretch answers like any other. Tests: Tier A with prerequisites above / below the stretch bar, Tier A not needing mastery, Tier B with all mastered / not, unsourced never, each TBD keeps its gate closed, frequency 0 keeps all off, mastered topics still selectable.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
