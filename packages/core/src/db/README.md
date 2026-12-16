# Recording a study attempt

Use `AttemptStore` from `@synapse/core` with the same `openDatabase` connection as `TutorLog`. Pass the current learner ID to every call.

## History order

Read chat answers and explicit attempts in insert order. Every learner has separate streams for questions, answers and notes. Leave `event_position` to the database on insert. The latest question and the most recent duplicate check use the same order even across connections and restarts.

`addAnswer` reserves the SQLite writer before reading, subject to the connection's lock wait. Inside your transaction it uses a savepoint. If you need several writes to succeed together, start with `BEGIN IMMEDIATE` before reading the latest question. A stale read in a deferred transaction can still fail on write. Roll back the outer transaction and recheck which question was answered. Retrying an entire tool request requires [separate handling](https://github.com/Mosaic-Labs-Dev/vanilla/issues/250).

[Migration 0005](../../migrations/0005_chat_event_order.sql) leaves earlier positions null. They sort first by UTC creation time then UUID, with the original order of exact ties unknown. Avoid assuming a single order across streams. See [ADR-0089](../../../../docs/decisions/0089-chat-event-order.md) for trade-offs.

## Saving an attempt

1. Call `startSession(learnerId)` to get the session ID. `sessions(learnerId)` shows a null end time while the session is open.
2. For an existing question, register each [rubric part](../queue/types.ts) once with `addRubricPart(learnerId, questionId, part)`. Use `rubricParts(learnerId, questionId)` to look up each item's part ID. Two questions can test the same item with different criteria.
3. Call `addAttempt(learnerId, { sessionId, questionId, response, partMarks })` once per submission. Each entry in `partMarks` identifies its `rubricPartId` and `score` (share earned). It can also carry `markingConfidence`, `feedback` and a `misconception`. The answer and its parts save together. A repeated submission gets a new ID even when the response text is identical.
4. Use `attempts(learnerId)` for the history, including chat answers, and `partMarks(learnerId, answerId)` for one answer's results. Call `endSession(learnerId, sessionId)` when study ends.

On the answer, supply only observed `responseTimeMs`, `marks` (awarded points), `markingConfidence` and `guessing`. Missing fields read back as null. The store does not calculate totals, infer timings or apply a confidence weight. See [A11](../../../../docs/parameters.md#a11) for units and [ADR-0076](../../../../docs/decisions/0076-attempt-ownership.md) for migration and rollback.
