# Brief: build issue #100

Read issue #100 (`gh issue view 100 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

This covers #100 (isomorphs of past-paper questions) and #158 (past-paper style examples in generation). Code already exists in `packages/core/src/questions/isomorph.ts` and `style-examples.ts` but nothing in the study loop calls it.

STEP 1, RESEARCH FIRST (maintainer asked for this): read the repo's research notes and ADRs on isomorph/twin generation, few-shot style examples, wording-overlap (C31) and difficulty checks (C32), ADR-0027, ADR-0039, ADR-0044, ADR-0080 (`docs/research/`, `docs/decisions/`, `docs/parameters.md`). If they are not enough to build safely, do fresh research with cited sources (DOI or URL for each claim; mark anything unchecked as unverified) and write it up as a short research note in `docs/research/`. Never invent values: anything unresolved (for example the number of style examples) stays TBD in `tunables.yaml` with a `docs/parameters.md` row and a `research-needed` issue you open and link.

STEP 2, BUILD: wire isomorph generation and style examples into question generation for the study loop (chat and web share core). Requirements from the issues: reserved/timed-condition papers and parts are never used as style examples or isomorph sources (test); isomorph keeps the source part's primary item tags after the embedding tag check, is a QuestionSpec with one rubric part per primary item, total marks equal printed marks where printed; passes wording-overlap and difficulty checks against its source; generated questions checked for wording overlap with style examples; a comparison with and without examples on the fixture course. If a check's threshold is TBD, the generated question is not served (fall back to the current generator) rather than served unchecked.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
