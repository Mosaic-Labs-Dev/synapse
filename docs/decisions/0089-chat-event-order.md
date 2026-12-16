# ADR-0089: Order chat history by stored position

- **Status:** Proposed (pending human review in [#276](https://github.com/Mosaic-Labs-Dev/vanilla/issues/276))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A16](../parameters.md#a16)

## Context

[UUIDv7 IDs](../../packages/core/src/db/ids.ts) share a timestamp within a millisecond. Their random bits can sort the earlier question last. [#238](https://github.com/Mosaic-Labs-Dev/vanilla/issues/238) shows how that can attach an answer to the wrong question or defeat duplicate suppression. The same ambiguity affects [attempt history](0076-attempt-ownership.md).

## Decision

We will keep the IDs and UTC times required by [ADR-0069](0069-sqlite-store-portable-to-postgres.md). Give each learner separate insert positions in questions, answers and notes. An [insert trigger](https://www.sqlite.org/lang_createtrigger.html) assigns the next position in the same transaction as the row. [SQLite serializes writers](https://www.sqlite.org/isolation.html), so this also covers separate connections and restarts. Both chat and explicit attempts write to the same answer stream.

Treat existing rows as earlier than new writes. Keep their position null and sort them by stored UTC creation time, then ID. This is a deterministic fallback. No stored evidence identifies which of two older events with identical times happened first.

## Alternatives considered

- A process-local UUID counter can order generation in one process. Persisting it safely would require coordination between writers, and generation could precede insertion in a different order.
- Assigning positions only in the application misses named-column inserts from older clients.
- Reconstructing earlier positions from timestamps would conceal uncertainty about ties.

## Consequences

Each stream needs an index and an extra write per insert. Positions order the rows still present. They are neither permanent identifiers nor a global timeline across tables. Rolling back a transaction rolls back its assigned positions. A future multi-writer database must serialize allocation explicitly.

When saving a chat answer on its own, [`addAnswer`](../../packages/core/src/db/tutor-log.ts) starts [`BEGIN IMMEDIATE`](https://www.sqlite.org/lang_transaction.html#deferred_immediate_and_exclusive_transactions) before looking up the question or checking for a duplicate. This reserves the writer even for a duplicate. The connection's [busy policy](https://www.sqlite.org/c3ref/busy_timeout.html) applies at acquisition. Contention can still fail the call.

Inside a caller's transaction, use a [savepoint](https://www.sqlite.org/lang_savepoint.html) so a failed answer can roll back without discarding earlier work. The caller must reserve the writer before reading to avoid a stale [WAL snapshot](https://www.sqlite.org/isolation.html). A stale snapshot requires restarting the outer transaction. Retrying a whole tool request after a new question is shown is a separate problem under [#250](https://github.com/Mosaic-Labs-Dev/vanilla/issues/250).

## Sources

- Davis, Peabody and Leach (2024), [RFC 9562 §6.2](https://www.rfc-editor.org/rfc/rfc9562.html#section-6.2), [text consulted](https://github.com/Mosaic-Software-SpA/rfc-mirror/blob/2a83102ea9261f3165775b4a9fd465448a2cf09a/mirror/rfc9562.txt#L1196).
- [SQLite savepoints](https://www.sqlite.org/lang_savepoint.html), [transaction isolation](https://www.sqlite.org/isolation.html) and [learner isolation](0006-per-student-data-only.md).
