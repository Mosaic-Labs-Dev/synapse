# ADR-0149: Deleting a learner overwrites their rows in place

- **Status:** Accepted
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0069](0069-sqlite-store-portable-to-postgres.md) §2 says deleting a learner removes every row with their `learner_id`. That is a promise about rows, not about bytes in the file: SQLite normally leaves deleted content in free pages and in the write-ahead log. [#252](https://github.com/Mosaic-Labs-Dev/vanilla/issues/252) showed a deleted learner's text could still be read from the file, and [#256](https://github.com/Mosaic-Labs-Dev/vanilla/issues/256) asked what a completed deletion may promise ([#152](https://github.com/Mosaic-Labs-Dev/vanilla/issues/152)).

The options in #256 were: remove rows only; clean the active database and its log; or also cover copies outside the connection. For cleaning the active file, [#548](https://github.com/Mosaic-Labs-Dev/vanilla/pull/548) used `VACUUM` after each delete, which rewrites the whole file every time. The other mechanism is [`PRAGMA secure_delete = ON`](https://www.sqlite.org/pragma.html#pragma_secure_delete), which makes SQLite overwrite deleted content with zeros as it is removed.

## Decision

- Every connection opens with `secure_delete = ON` (already the case since #548), including while migrations run, so content freed by a delete or by a migration's `DROP TABLE` is overwritten.
- `TutorLog.deleteLearner` deletes the learner's rows and then runs `PRAGMA wal_checkpoint(TRUNCATE)`, so no older copy of the rows stays in the write-ahead log. It does not run `VACUUM`: the file is not rebuilt and keeps its size.
- If another connection holds a read open, the checkpoint can't finish. The rows are still deleted; `deleteLearner` throws, and calling it again with the same ID once readers have finished completes the clean-up.

### What the promise covers

After `deleteLearner` returns, the learner's rows are gone and the content of those rows has been overwritten in the active database file and its log.

It does **not** cover:

- backups, exports (`exportLearnerFile`) and uploaded original files made before the delete, which stay as they are;
- free pages left by a version that ran before secure deletion was turned on (before #548), which may still hold older text;
- virtual tables such as FTS indexes, which `secure_delete` does not scrub (see the limitation note in the SQLite documentation above); the store has none today;
- the physical storage medium, which may keep old blocks after the file is overwritten.

Any text shown to a student about deletion must say this plainly.

## Alternatives

- **`VACUUM` after each delete (#548):** also clears free pages left by older versions, but rewrites the whole database on every deletion.
- **Rows only:** simplest, but deleted text could be read from the file until SQLite reused the pages.
- **Also delete copies:** backups, exports and originals live outside the store; deleting them silently is out of scope (#256).

## Consequences

- A delete costs about as much as the rows it removes, not the size of the whole file.
- The file doesn't shrink after a delete; freed pages are reused by later writes.
- A database last written by a version before #548 may keep older text in free pages until those pages are reused. A one-time `VACUUM` would clear it; this ADR does not add one.

## Withdrawal

Restore the `VACUUM` step in `deleteLearner` and its tests, and mark this ADR superseded. No data or schema change is involved.
