# Recording a study attempt

Use `AttemptStore` from `@synapse/core` with the same `openDatabase` connection as `TutorLog`. Pass the current learner ID to every call.

1. Call `startSession(learnerId)` to get the session ID. `sessions(learnerId)` shows a null end time while the session is open.
2. For an existing question, register each [rubric part](../queue/types.ts) once with `addRubricPart(learnerId, questionId, part)`. Use `rubricParts(learnerId, questionId)` to look up each item's part ID. Two questions can test the same item with different criteria.
3. Call `addAttempt(learnerId, { sessionId, questionId, response, partMarks })` once per submission. Each entry in `partMarks` identifies its `rubricPartId` and `score` (share earned). It can also carry `markingConfidence`, `feedback` and a `misconception`. The answer and its parts save together. A repeated submission gets a new ID even when the response text is identical.
4. Use `attempts(learnerId)` for the history, including chat answers, and `partMarks(learnerId, answerId)` for one answer's results. Call `endSession(learnerId, sessionId)` when study ends.

On the answer, supply only observed `responseTimeMs`, `marks` (awarded points), `markingConfidence` and `guessing`. Missing fields read back as null. The store does not calculate totals, infer timings or apply a confidence weight. See [A11](../../../../docs/parameters.md#a11) for units and [ADR-0076](../../../../docs/decisions/0076-attempt-ownership.md) for migration and rollback.

## Concurrent file access

Use `openDatabase(path)` for each process. It waits for short lock conflicts, enables WAL and foreign keys, and checks each pending migration again under a write lock. [C70](../../../../docs/parameters.md#c70) is the installation default in [tunables.yaml](../../tunables.yaml). It applies before a learner is known. Each wait blocks the calling thread, and sustained contention can still fail. If another process is holding a long transaction, let it finish before retrying startup. Keep the database, WAL and migration ledger together.

For a connection you create yourself, `migrate(db)` preserves your busy policy. The write lock protects migration order only. Use transactions where application operations need several statements to succeed together. See [ADR-0083](../../../../docs/decisions/0083-sqlite-contention.md).
