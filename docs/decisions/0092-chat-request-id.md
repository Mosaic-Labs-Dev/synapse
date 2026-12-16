# ADR-0092: Identify retried chat requests within one learner’s history

- **Status:** Proposed (pending human review in [#298](https://github.com/Mosaic-Labs-Dev/vanilla/issues/298))
- **Date:** 2026-12-16
- **Deciders:** Pending review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A17](../parameters.md#a17)

## Context

[The current handler](https://github.com/Mosaic-Labs-Dev/vanilla/blob/d7bb5ef/packages/mcp/src/tutor-tools.ts) saves the previous answer with the next question. If the response is lost, repeating the call finds a different latest question. [#250](https://github.com/Mosaic-Labs-Dev/vanilla/issues/250) reproduces duplicate notes and an answer attached to the wrong question.

## Decision

We will accept an optional `requestId` on `ask_question`. Generate a fresh opaque, nonblank ID for each intended turn. Reuse it with exactly the same arguments only to retry that turn. Never use personal data or a secret as an ID.

Within a [learner](0006-per-student-data-only.md), the first successful call binds its ID to the validated question, previous answer and note. Save a receipt referencing the new question alongside all writes in one [savepoint](https://www.sqlite.org/lang_savepoint.html). A matching retry returns the original displayed prompt without repeating any writes, including after reopening the database. A changed payload under that ID fails. A competing write can still cause a lock error. Start a fresh transaction and retry with the same ID.

For example, send `{"requestId":"turn-B","question":"Second?","previousAnswer":"A","note":"Review the units"}` after the first question. If the response is lost, repeat the same call with `turn-B`. A later intentional repeat of the same exercise gets a fresh ID. Replaying `turn-B` after a subsequent turn shows its old prompt without making it the current question. Reconcile the latest turn before collecting another answer.

The [shared store](0069-sqlite-store-portable-to-postgres.md) retains SHA-256 digests of the learner-scoped request ID and payload, and the question reference. This avoids storing a raw ID or copying the rubric, key, answer or note into a receipt. Digests are sensitive. Someone who knows likely inputs can test guesses. Hosts may also display [tool arguments](0080-question-spec.md).

## Alternatives considered

- Require an ID immediately. That breaks existing calls.
- Match identical inputs or use a time window. A genuine repeat can have identical text at any interval.
- Keep receipts in memory. Restarts and other processes lose the lookup.

## Consequences

Unkeyed calls remain usable and can still duplicate a turn on retry. The client must preserve IDs before submitting. Live host support is **unverified**. The [replacement loop](https://github.com/Mosaic-Labs-Dev/vanilla/issues/92) can revisit the requirement. Ordering new turns with tied timestamps remains [separate](https://github.com/Mosaic-Labs-Dev/vanilla/issues/238).

Receipts grow with keyed questions and follow the owning question’s lifetime. Keep applied migration 0006 and all existing data when reverting the adapter. See [#298](https://github.com/Mosaic-Labs-Dev/vanilla/issues/298) for rollback.

## Sources

- [MCP replay tests](../../packages/mcp/test/server.test.ts), [transaction and restart tests](../../packages/core/test/chat-turn.test.ts), [receipt schema](../../packages/core/migrations/0006_chat_requests.sql).
- [Composite ownership and atomic writes](0076-attempt-ownership.md) and [shared core](0064-share-everything-thin-platform-adapters.md).
- [NIST FIPS 180-4, SHA-256](https://doi.org/10.6028/NIST.FIPS.180-4) and [Node crypto.createHash](https://nodejs.org/api/crypto.html#cryptocreatehashalgorithm-options). The optional contract and digest choice are design judgements.
