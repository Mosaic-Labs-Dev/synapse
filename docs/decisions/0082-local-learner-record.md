# ADR-0082: Read the local learner from SQLite during the map transition

- **Status:** proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A11](../parameters.md#a11), [B6](../parameters.md#b6), unchanged

## Context

The [JSON store](../../packages/core/src/store/json-file-store.ts) bundles a learner, map and queue. [#93](https://github.com/Mosaic-Labs-Dev/vanilla/issues/93) moves learner reads into SQLite. On `dev`, [migration 0004 and the map store](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/db/course-map.md) already exist. The [web upload](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/store/initial-course.ts) still creates `dev.json` with an empty learner. [#417](https://github.com/Mosaic-Labs-Dev/vanilla/issues/417) needs [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) to settle map ownership and reader compatibility before switching the writer. [#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61) connects the selector.

## Decision

The proposed [shared store](../../packages/core/src/store/study-store.ts) reads the learner from SQLite and only the map and queue from JSON for status. Leave the file intact. Explain the source once per open store and mention [import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149) conditionally. A missing file can hide an existing SQLite course from status. Keep model data out of public responses.

The [implementation](../../packages/core/src/db/learner-store.ts) keeps ability and FSRS rows per learner and item. Manual and learned overrides can coexist. Only the small override value uses JSON in those rows.

The core accepts explicit submissions through the [session and attempt store](../../packages/core/src/db/attempt-store.ts). Connecting that path to [MCP](https://github.com/Mosaic-Labs-Dev/vanilla/issues/142) and [web](https://github.com/Mosaic-Labs-Dev/vanilla/issues/143) follows separately. Each submission has its own identity. For a complete [marking result](0074-marking-result.md), read the stored rubric, match the item IDs and write the answer and parts in one [savepoint](0076-attempt-ownership.md). Overall marks and confidence remain separate observations. Neither path estimates missing measurements.

Chat has no study session ID. Preserve [consecutive answer suppression](0076-attempt-ownership.md) and, when integrating with [#301](https://github.com/Mosaic-Labs-Dev/vanilla/pull/301), the [keyed request receipts](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/docs/decisions/0092-chat-request-id.md) in 0006 ([A17](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/docs/parameters.md#a17)). An identical keyed retry replays the recorded result without another write. Unkeyed calls can still duplicate a turn.

## Pending human review

- **Aliases.** [Web](../../packages/web/src/main.ts) uses `dev`, [MCP](../../packages/mcp/src/main.ts) uses `local`. Against one file both resolve to the [same local UUID](../../packages/core/src/db/tutor-log.ts). Distinct JSON maps can reuse an item key for different skills. The [one-map rule](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/docs/parameters.md#a15) covers SQLite only. [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) must settle whether to share one course file or reconcile the aliases, including which learner history [#149](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149) can import.
- **Exam date.** [0003](../../packages/core/migrations/0003_learner_record.sql) proposes the [optional date](0045-exam-date-optional.md) on the learner to match the current record. A course column could distinguish courses. Several exams within one course need [individual dates and weights](0056-several-exams-add-up.md). Location remains open in #233.

Read only map and queue fields from legacy files for status. Warn on the first legacy course read per open store. Leave it unchanged. Keep model data out of public status responses.

## Alternatives considered

- Loading the entire legacy record makes a stale learner schema block map access.
- Reading a SQLite course first and falling back to JSON exposes stored maps sooner, but needs a rule for disagreeing copies and the queue.
- Importing only the map through [the SQLite writer](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/db/map-store.ts) shortens the transition. Ownership and stable item keys need checking before the first write.
- Blocking file reads until #149 avoids pairing two sources but hides current uploads. Automatic learner import bypasses the planned dry run.

## Consequences

If an alias is ambiguous, keep the original file intact and select a verified single-learner database as described in the [startup instructions](../../README.md#local-study-data). Integrate [#235](https://github.com/Mosaic-Labs-Dev/vanilla/pull/235)'s conditional learner creation before [#261](https://github.com/Mosaic-Labs-Dev/vanilla/pull/261). Waiting on a migration lock cannot protect a subsequent learner lookup and insert. Concurrent access remains open in [#254](https://github.com/Mosaic-Labs-Dev/vanilla/issues/254).

In [WAL mode](https://github.com/sqlite/sqlite/blob/57520227c95396ce39ba6ecaac8d475b78dd3964/src/wal.c#L3816-L3824), another connection can commit after a rubric read. SQLite rejects a write from the old snapshot. The [store](../../packages/core/src/db/attempt-store.ts) rolls back the submission and leaves any outer transaction to its caller. Start a fresh transaction and check the current rubric before resubmitting. Later edits to a saved question and lower-level writes remain open in [#253](https://github.com/Mosaic-Labs-Dev/vanilla/issues/253).

The [migration runner](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/db/database.ts) applies missing versions. Check 0003 against a populated database with 0004, 0006 and 0007 already recorded. Verify existing rows, keyed retries, foreign keys and a failed upgrade before rollout.

For rollback, stop writers and preserve the database, WAL, migration ledger and JSON files. Reverting the adapters restores JSON learner reads and the [first-row lookup](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/db/tutor-log.ts#L22-L32). Verify ownership and reconcile newer SQLite state before allowing writes. Keep 0003 and its tables intact. A [forward migration](0069-sqlite-store-portable-to-postgres.md) must account for the existing column and tables. Recreating them would fail.

## Sources

- [Current learner record](../../packages/core/src/learner/types.ts) and [override precedence](../../packages/core/src/tunables/tunables.ts)
- [ADR-0064, shared core](0064-share-everything-thin-platform-adapters.md) and [ADR-0069, storage conventions](0069-sqlite-store-portable-to-postgres.md)
- [SQLite upsert](https://sqlite.org/lang_upsert.html) and [savepoints](https://sqlite.org/lang_savepoint.html)
- [Concurrent rubric edit, nested rollback and legacy file tests](../../packages/core/test/study-store.test.ts)
