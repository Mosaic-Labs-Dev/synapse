# Shared SQLite store

## Running migrations

`openDatabase` applies the numbered [SQL files](../../migrations/) and returns a connection with foreign keys enabled. Call `migrate(db)` outside any transaction. It manages one transaction per file and restores the connection's original foreign key setting before returning or throwing.

For a [table rebuild](https://www.sqlite.org/lang_altertable.html#otheralter), create the replacement, copy the rows, drop the old table, rename the replacement and recreate its indexes. Leave transaction control to the runner. Foreign key actions are suspended during migrations, so write any intended changes to child rows explicitly. A [foreign key violation](https://www.sqlite.org/pragma.html#pragma_foreign_key_check) rolls back the file and its ledger entry. Test that child rows survive as well. A clean check alone missed the lost history in [#251](https://github.com/Mosaic-Labs-Dev/vanilla/issues/251).

## Recording a study attempt

Use `AttemptStore` from `@synapse/core` with the same `openDatabase` connection as `TutorLog`. Pass the current learner ID to every call.

1. Call `startSession(learnerId)` to get the session ID. `sessions(learnerId)` shows a null end time while the session is open.
2. For an existing question, register each [rubric part](../queue/types.ts) once with `addRubricPart(learnerId, questionId, part)`. Use `rubricParts(learnerId, questionId)` to look up each item's part ID. Two questions can test the same item with different criteria.
3. Call `addAttempt(learnerId, { sessionId, questionId, response, partMarks })` once per submission. Each entry in `partMarks` identifies its `rubricPartId` and `score` (share earned). It can also carry `markingConfidence`, `feedback` and a `misconception`. The answer and its parts save together. A repeated submission gets a new ID even when the response text is identical.
4. Use `attempts(learnerId)` for the history, including chat answers, and `partMarks(learnerId, answerId)` for one answer's results. Call `endSession(learnerId, sessionId)` when study ends.

On the answer, supply only observed `responseTimeMs`, `marks` (awarded points), `markingConfidence` and `guessing`. Missing fields read back as null. The store does not calculate totals, infer timings or apply a confidence weight. See [A11](../../../../docs/parameters.md#a11) for units and [ADR-0076](../../../../docs/decisions/0076-attempt-ownership.md) for migration and rollback.
