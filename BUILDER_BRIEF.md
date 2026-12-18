# Brief: build issue #788

Read issue #788 (`gh issue view 788 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

MAINTAINER DECISION (18 Dec), write it up as a new ADR (next free number) that builds on ADR-0152 (off-syllabus parts kept and flagged):
- Stretch questions are exam parts or questions outside the syllabus map. Their SOURCE decides when they may be offered:
  - Tier A, "stretch on prerequisites": the course's own past papers, specimen papers and examiner reports, plus course or teacher-written questions (problem sets, supervisions, mocks). Offered only once the prerequisite topics they build on are mastered.
  - Tier B: reading-list textbooks and questions from anywhere else. Offered only once ALL main syllabus content is mastered and stable.
  - AI-generated or unsourced questions are never a stretch source.
- Add ONE tunable, the mastery threshold (link research issue #821): the confidence and stability level at which a topic counts as mastered for a student. Value TBD in `tunables.yaml` with a `docs/parameters.md` row; while TBD, nothing counts as mastered, so no stretch is offered. It is a gating and reporting label only and must NOT change how selection scores or serves questions (mastered topics can still be served). Put the mastery check in one shared core function so it can be adapted as the algorithms change.
- Stretch frequency stays the existing C109 (TBD, #789); while unset or 0, stretch is off.

Build: wire `pickStretchPart` (packages/core/src/selector/practice-pick.ts) into the study loop for chat (study_next) and the web app, applying the tier gate; record the source tier on stretch parts (they come from extraction: past papers are Tier A; add a field if needed via a new migration); store the mark for a stretch answer like any other; tests for each gate (tier A with prerequisites mastered / not, tier B with all mastered / not, unsourced never, threshold TBD keeps everything off, frequency 0 keeps everything off, mastered topics still selectable).

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
