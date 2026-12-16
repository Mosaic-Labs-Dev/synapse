# ADR-0088: Store a first course map with stable item keys

- **Status:** Proposed (pending human review in [#275](https://github.com/Mosaic-Labs-Dev/vanilla/issues/275))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A15](../parameters.md#a15)

## Context

The [extractor](../../packages/core/src/extraction/merge.ts) keeps the original item key when two lectures describe the same skill. [Rubrics](../../packages/core/migrations/0002_sessions_attempts_marks.sql) and the [learner record](../../packages/core/src/learner/types.ts) refer to those keys. Reassigning a key to a different skill can change what an earlier attempt means.

## Decision

We will write a learner’s first complete map in one [savepoint](https://www.sqlite.org/lang_savepoint.html). A second write fails without replacing any data. Preserve the [syllabus](../../packages/core/src/extraction/syllabus.ts), item order and source pages, directed links, separate learn-together groups, [merge evidence](0018-merge-cautiously.md) and paper parts with their primary and secondary tags. Each row has a UUIDv7 identity under [ADR-0069](0069-sqlite-store-portable-to-postgres.md). Keep extraction keys separately and check references within the learner and course as in [ADR-0076](0076-attempt-ownership.md).

The selector reads the stored item graph and requires marks at stake and reference difficulty from the caller. A [paper part](../../packages/core/src/extraction/past-papers.ts) carries a share conditional on answering its question. It supplies neither a forecast for the next exam nor a difficulty estimate. Keep the scorer and weighting policy in [ADR-0072](0072-selector-v1-working-choices.md) and [ADR-0059](0059-topic-weights-bayesian-update.md) separate.

## Alternatives considered

- Replace a course on every upload. The [incremental update](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140) must first reconcile stable identities.
- Allow multiple active courses with overlapping keys. That needs course-aware history throughout the store.
- Save the whole map as JSON. This prevents the database from checking learner ownership of each relationship.

## Consequences

Keep existing files intact for [explicit import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149). Until the adapters switch together, do not treat a missing SQLite map as evidence that the corresponding legacy directory is empty. If the boundary is declined, disable the new writer and keep its rows and migration ledger. Change the schema only by a forward migration.

## Sources

[Map contract](../../packages/core/src/map/types.ts), [shared SQLite store](0069-sqlite-store-portable-to-postgres.md) and [issue #148](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148). The create-only boundary is a design judgement under [#275](https://github.com/Mosaic-Labs-Dev/vanilla/issues/275).
