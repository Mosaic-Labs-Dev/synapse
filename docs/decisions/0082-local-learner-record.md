# ADR-0082: Read the local learner from SQLite during the map transition

- **Status:** proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A11](../parameters.md#a11), [B6](../parameters.md#b6), unchanged

## Context

The [JSON store](../../packages/core/src/store/json-file-store.ts) bundles a learner, map and queue. [#93](https://github.com/Mosaic-Labs-Dev/vanilla/issues/93) moves learner reads before [map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148) and [legacy import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149).

## Decision

Use the [local learner UUID](../../packages/core/src/db/tutor-log.ts) for the web development alias `dev` and MCP alias `local` in their respective installations. Check the alias before serving requests. If several learners exist, stop and write recovery guidance to standard error. The oldest row alone cannot establish ownership. Keep the optional exam date on the learner until courses have exams. Keep ability and FSRS rows per item, and override rows per tunable and source. Manual and learned entries can coexist. Only the small override value uses JSON inside SQLite.

The core accepts explicit submissions through the [session and attempt store](../../packages/core/src/db/attempt-store.ts). Connecting that path to [MCP](https://github.com/Mosaic-Labs-Dev/vanilla/issues/142) and [web](https://github.com/Mosaic-Labs-Dev/vanilla/issues/143) follows separately. Each submission has its own identity. For a complete [marking result](0074-marking-result.md), read the stored rubric, match the item IDs and write the answer and parts in one [savepoint](0076-attempt-ownership.md). Overall marks and confidence remain separate observations. Chat tools without session IDs retain [their existing retry rule](0076-attempt-ownership.md). Neither path estimates missing measurements.

Read only map and queue fields from legacy files for status. Warn on the first legacy course read per open store. Leave it unchanged. Keep model data out of public status responses.

## Alternatives considered

- Loading the entire legacy record makes a stale learner schema block map access.
- Ignoring every file hides existing maps. Automatic import bypasses the dry run in #149.

## Consequences

If an alias is ambiguous, keep the original file intact and select a verified single-learner database as described in the [startup instructions](../../README.md#local-study-data). Concurrent access remains open in [#254](https://github.com/Mosaic-Labs-Dev/vanilla/issues/254).

In [WAL mode](https://github.com/sqlite/sqlite/blob/57520227c95396ce39ba6ecaac8d475b78dd3964/src/wal.c#L3816-L3824), another connection can commit after a rubric read. SQLite rejects a write from the old snapshot. The [store](../../packages/core/src/db/attempt-store.ts) rolls back the submission and leaves any outer transaction to its caller. Start a fresh transaction and check the current rubric before resubmitting. Later edits to a saved question and lower-level writes remain open in [#253](https://github.com/Mosaic-Labs-Dev/vanilla/issues/253).

Old JSON learner state remains on disk and needs explicit import before it contributes to study. Until then, SQLite can have an empty model alongside a populated legacy map. Keep both when reverting the adapters. [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) covers rollback and how to review this boundary.

## Sources

- [Current learner record](../../packages/core/src/learner/types.ts) and [override precedence](../../packages/core/src/tunables/tunables.ts)
- [ADR-0064, shared core](0064-share-everything-thin-platform-adapters.md) and [ADR-0069, storage conventions](0069-sqlite-store-portable-to-postgres.md)
- [SQLite upsert](https://sqlite.org/lang_upsert.html) and [savepoints](https://sqlite.org/lang_savepoint.html)
- [Concurrent rubric edit, nested rollback and legacy file tests](../../packages/core/test/study-store.test.ts)
