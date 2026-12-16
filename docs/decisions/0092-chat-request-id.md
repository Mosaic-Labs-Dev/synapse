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

We will accept an optional `requestId` on `ask_question`. Generate a fresh opaque, nonblank ID for each intended turn, unique across all chats for this [learner](0006-per-student-data-only.md). IDs have no expiry window. Reuse an ID with exactly the same arguments only to retry that turn. Never use personal data or a secret as an ID.

The first successful call binds its ID to the validated question, previous answer and note. Save a [receipt](../../packages/core/migrations/0006_chat_requests.sql) referencing the new question alongside all writes in one transaction. A matching retry returns the original displayed prompt without repeating any writes, including after reopening the database. A changed payload under that ID fails. Retry with the original inputs or use a fresh ID for a new turn. Check which question an answer belongs to before resubmitting it.

For example, send `{"requestId":"turn-B","question":"Second?","previousAnswer":"A","note":"Review the units"}` after the first question. If the response is lost, repeat the same call with `turn-B`. A later intentional repeat of the same exercise gets a fresh ID.

On replay, [core](../../packages/core/src/db/chat-turn.ts) compares the receipt's question ID with the learner's latest question ID, even if the prompts match. A current prompt still returns as a string. For an older question, core returns `{ stale: true, prompt }`. The [MCP result](../../packages/mcp/src/tutor-tools.ts) then includes `{"question":"Second?","stale":true}` in structured content and marks the old prompt as history in the text. Do not show that question or solicit an answer. The next `previousAnswer` would go to the latest question.

If an answer is unsaved, pause and confirm the intended question with the learner. Keep the answer pending if its target is uncertain. `get_learner_record` returns answers and notes and cannot identify an unanswered current question. When no answer is pending, start a new question with a fresh ID and omit `previousAnswer` and `note`.

Use [BEGIN IMMEDIATE](https://www.sqlite.org/lang_transaction.html) before reading the receipt. This reserves the writer even for a replay, but avoids trying to write from a [stale WAL snapshot](https://www.sqlite.org/isolation.html). Another writer can still prevent the transaction from starting. Inside a caller's transaction, use a [savepoint](https://www.sqlite.org/lang_savepoint.html). If its snapshot becomes stale, the caller must roll back the outer transaction and retry from a fresh snapshot with the same ID and inputs.

The [shared store](0069-sqlite-store-portable-to-postgres.md) retains SHA-256 digests of the learner-scoped request ID and payload, and the question reference. This avoids storing a raw ID or copying the rubric, key, answer or note into a receipt. Digests are sensitive. Someone who knows likely inputs can test guesses. Hosts may also display [tool arguments](0080-question-spec.md).

## Alternatives considered

- Require an ID immediately. That breaks existing calls.
- Match identical inputs or use a time window. A genuine repeat can have identical text at any interval.
- Keep receipts in memory. Restarts and other processes lose the lookup.

## Consequences

Unkeyed calls remain usable and can still duplicate a turn on retry. The client must preserve IDs before submitting. Live host support is **unverified**. A stale check reflects [chat order](../../packages/core/src/db/tutor-log.ts) only at the time of the transaction. It cannot protect a later answer if another chat advances in between. Ordering new turns with tied timestamps remains [separate](https://github.com/Mosaic-Labs-Dev/vanilla/issues/238). Reassess the stale result and optional ID under [#298](https://github.com/Mosaic-Labs-Dev/vanilla/issues/298) for the [replacement loop](https://github.com/Mosaic-Labs-Dev/vanilla/issues/92).

Receipts grow with keyed questions and follow the owning question’s lifetime. Before reverting core and adapter changes, suspend automatic retries and resolve outstanding calls against the original history. Keep applied migration 0006, its ledger entry and all existing data. See [#298](https://github.com/Mosaic-Labs-Dev/vanilla/issues/298) for rollback.

## Sources

- [MCP replay tests](../../packages/mcp/test/server.test.ts), [transaction and restart tests](../../packages/core/test/chat-turn.test.ts), [receipt schema](../../packages/core/migrations/0006_chat_requests.sql).
- [Composite ownership and atomic writes](0076-attempt-ownership.md) and [shared core](0064-share-everything-thin-platform-adapters.md).
- [NIST FIPS 180-4, SHA-256](https://doi.org/10.6028/NIST.FIPS.180-4) and [Node crypto.createHash](https://nodejs.org/api/crypto.html#cryptocreatehashalgorithm-options). The optional contract and digest choice are design judgements.
