# Shared SQLite store

## Running migrations

`openDatabase` applies the numbered [SQL files](../../migrations/) and returns a connection with foreign keys enabled. Call `migrate(db)` outside any transaction. It manages one transaction per file and restores the connection's original foreign key setting before returning or throwing.

For a [table rebuild](https://www.sqlite.org/lang_altertable.html#otheralter), leave transaction control to the runner. Foreign key actions are suspended during migrations, so write any intended changes to child rows explicitly.

1. Record the definitions of affected indexes, triggers and views from [`sqlite_schema`](https://www.sqlite.org/schematab.html). Include views and triggers on other tables that reference the table being rebuilt.
2. Create the replacement and copy the rows. Drop dependent views and triggers that would refer to a missing table during the swap. Drop the old table and rename the replacement.
3. Recreate the indexes, views and triggers in dependency order, adapting their definitions to the new schema. Test that the views still work, new writes fire the triggers and existing child rows survive. A clean foreign key check alone missed the lost history in [#251](https://github.com/Mosaic-Labs-Dev/vanilla/issues/251).

Before committing each pending file, [the runner](database.ts) runs [`PRAGMA foreign_key_check`](https://www.sqlite.org/pragma.html#pragma_foreign_key_check) across the entire main database. If even one orphan remains, including one left by another tool in an unrelated table, the runner rolls back that file and its ledger entry and stops before later migrations. The error names the migration file and the first reported child table. It omits the row identifier. Run `PRAGMA foreign_key_check` to inspect pre-existing violations. Violations introduced by the failed file disappear on rollback, so reproduce those on a test copy and inspect them before rollback.

## Recording a study attempt

Use `AttemptStore` from `@synapse/core` with the same `openDatabase` connection as `TutorLog`. Pass the current learner ID to every call.

1. Call `startSession(learnerId)` to get the session ID. `sessions(learnerId)` shows a null end time while the session is open.
2. For an existing question, register each [rubric part](../queue/types.ts) once with `addRubricPart(learnerId, questionId, part)`. Use `rubricParts(learnerId, questionId)` to look up each item's part ID. Two questions can test the same item with different criteria.
3. Call `addAttempt(learnerId, { sessionId, questionId, response, partMarks })` once per submission. Each entry in `partMarks` identifies its `rubricPartId` and `score` (share earned). It can also carry `markingConfidence`, `feedback` and a `misconception`. The answer and its parts save together. A repeated submission gets a new ID even when the response text is identical.
4. Use `attempts(learnerId)` for the history, including chat answers, and `partMarks(learnerId, answerId)` for one answer's results. Call `endSession(learnerId, sessionId)` when study ends.

On the answer, supply only observed `responseTimeMs`, `marks` (awarded points), `markingConfidence` and `guessing`. Missing fields read back as null. The store does not calculate totals, infer timings or apply a confidence weight. See [A11](../../../../docs/parameters.md#a11) for units and [ADR-0076](../../../../docs/decisions/0076-attempt-ownership.md) for migration and rollback.

## Moving a learner to another machine

`exportLearnerFile(db, learnerId, path)` writes one JSON file with every row the store holds for that learner: the learner row, and every row in every other table whose `learner_id` is theirs. Other learners' rows are never read ([ADR-0006](../../../../docs/decisions/0006-per-student-data-only.md)). The file also lists the migrations the store had. It holds the learner's answers, notes, marks and course map, so keep it on the learner's own machines ([ADR-0068](../../../../docs/decisions/0068-local-and-self-hosted-only-for-now.md)). It is created readable only by its owner where the OS supports that, and never overwrites an existing file.

`importLearnerFile(db, path)` adds that learner to another store in one transaction. It refuses, and writes nothing, when:

- the file's migrations differ from the store's (`SchemaMismatchError`): import with the same version of the app that exported it;
- the learner is already in the store;
- any row belongs to another learner, names a table or column the store doesn't have, or breaks a foreign key.

`exportLearner` and `importLearner` do the same with an object instead of a file. Every table except `schema_migrations` must have a `learner_id` column, so a new table is exported without changing this code; export throws if one doesn't. Data in `JsonFileStore` (the development store) is not part of the export.
