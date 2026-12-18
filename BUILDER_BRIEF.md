# Brief: build issue #167

Read issue #167 (`gh issue view 167 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

This covers #167 and #165 together. DECISION (maintainer, 18 Dec): keep REBUILDING FSRS memory and item ability from stored answers on each pick, as `packages/core/src/selector/practice-pick.ts` and `chat-study.ts` do today. Do NOT add tables or migrations to persist that state. Only add the missing rules to the replay:
- FSRS (ADR-0077, B24): Good for clear unaided recall; Again for clear failure, including failure despite help (counts once); defer everything else (guess, partial, missing or ambiguous evidence) and record why in the returned data. A deferred review leaves stability, difficulty and lastReview unchanged. Never infer help or a guess from a missing flag.
- Ability (ADR-0071, #165): one update per rubric-part mark; answers with no part marks are skipped, never treated as 0; a question with no difficulty estimate (C4) is skipped and logged, not thrown or defaulted. Do not change the update maths.
- Same rules in the web and MCP paths (they share core).
Record the keep-rebuilding decision in a short new ADR (next free number) with rollback (switch to persisted state later if replay becomes slow) and link it from #165 and #167's done-when items it replaces.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
