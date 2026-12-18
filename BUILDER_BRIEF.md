# Brief: build issue #167

Read issue #167 (`gh issue view 167 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

Today `packages/core/src/selector/practice-pick.ts` and `chat-study.ts` rebuild FSRS memory by replaying turns with right = good and wrong = again. Finish #167: apply ADR-0077 grading (B24): Good for clear unaided recall, Again for clear failure including failure despite help (counts once), defer everything else and record the reason; a deferred review leaves stability, difficulty and lastReview unchanged; never infer help or a guess from a missing flag. Persist per-item FSRS state in the SQLite store (new migration if no table exists on dev) and have the selector read it, keeping the replay as the way to rebuild state if needed. Use the B6 weights via `Fsrs.fromTunables`.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
