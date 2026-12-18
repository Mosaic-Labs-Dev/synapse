# ADR-0155: Rebuild item memory and ability from stored answers on each pick

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** Pending maintainer review
- **Supersedes:** None. Settles how [#165](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165) and [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) store state.
- **Superseded by:** None
- **Parameters:** [B24](../parameters.md#b24), [C43](../parameters.md#c43) (both unchanged)

## Context

#165 and #167 asked for per-item ability and FSRS state to be written to tables (`item_abilities`, `fsrs_states`) after each attempt. The selector already rebuilds both by replaying the learner's stored answers in time order (`practiceBeliefs` in `packages/core/src/selector/practice-pick.ts`), for the web and MCP paths alike, because both share the core.

## Decision

Keep rebuilding on each pick. Add no tables or migrations for ability or FSRS state. The replay now applies these rules:

- **FSRS** ([ADR-0077](0077-fsrs-review-grades.md), B24): Good for clear unaided recall, Again for clear failure (including failure despite help, counted once), and defer everything else. A deferred review leaves stability, difficulty and last review unchanged, and the replay returns the turn and reason. A missing flag is never read as help or as a guess. Without a retrieval verdict a review is deferred, so until [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) stores one, only an explicit contest is read from the store and no memory starts from stored practice.
- **Ability** ([ADR-0071](0071-ability-update-moment-matching.md)): one update per rubric-part mark with the update maths unchanged. An answer with no part mark is skipped, never scored 0. A question with no difficulty estimate (C4) is skipped and reported, not thrown on or defaulted.

## Consequences

The state can never disagree with the stored answers, and nothing needs backfilling. The cost of a pick grows with the learner's history. The first memory still starts on the first clear recall (C43 is TBD).

## Rollback

If replay becomes slow, persist the state: add a numbered migration for per-learner, per-item state with the last applied attempt, keep the replay as the check that stored state equals the replay, and switch the selector to read the table. The grading and skip rules live in `model/review-grade.ts` and `replayPractice`, so they carry over unchanged.
