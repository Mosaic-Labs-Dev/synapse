# Brief: build issue #264

Read issue #264 (`gh issue view 264 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

This covers #264 and #263 together (both in the SQLite learner/study store).
- #264: in `openStudyStore` only show the "multiple learners / set the database path" advice for the actual multiple-learner error, not for SQLITE_BUSY or other errors (report those plainly). In `LearnerStore.read`, one invalid row must not make the whole learner unreadable: follow what the issue's done-when says (skip and report the bad row or fail narrowly), never silently change data. Note the env var is now `VANILLA_*` (no SYNAPSE_ names).
- #263: `LearnerStore.setOverride` must validate the tunable ID and value against the tunable spec when written (as `Tunables.withOverride` does, ADR-0048), refusing unknown IDs and invalid values; and allow clearing learner fields as the issue asks.
Use the issue texts as the acceptance criteria. Add tests for each failure path.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
