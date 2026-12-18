# Shared SQLite store

## Running migrations

The caller owns a connection only after `openDatabase` returns. If setup or migration fails after opening, the opener must close that handle before propagating the failure. A retry opens a new connection. A caller passing its own connection to `migrate` keeps ownership even on failure.

`openDatabase` applies the numbered [SQL files](../../migrations/) and returns a connection with foreign keys enabled. Call `migrate(db)` outside any transaction. It manages one transaction per file and restores the connection's original foreign key setting before returning or throwing.

Each eligible SQL file must have a unique four-digit version. Gaps are allowed. If two filenames share a version, startup reports both names before creating the migration ledger or running a pending file. This check also covers files whose number is already recorded. Compare the release's file list with the database's recorded versions and names. Return to the last compatible build while the discrepancy is investigated. Keep all data and receipts intact. Never renumber applied SQL. A single file that reuses a recorded number under another name needs a [separate compatibility review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/507).

### Migration order

Number a new migration above the highest file on `dev`. If a pending file is numbered below the highest version this database has already recorded, startup stops with `MigrationOrderError` before running any pending file. The error names the file, its version and the highest recorded version. The ledger, schema, data and foreign key setting are unchanged. Gaps with no pending file are fine, and versions already recorded are skipped as before ([ADR-0148](../../../../docs/decisions/0148-refuse-lower-migration-versions.md)).

To recover:

1. Keep the database file. Don't edit `schema_migrations` or delete files to get past the error.
2. Return to the previous Vanilla version, which opens the same database as before.
3. Report the error. The fix is a release that renumbers the new file above the highest recorded version. Renumber only a file no database has applied yet: renaming an applied file can run the same SQL twice. A file some databases already applied needs a tested upgrade for each history.

For a [table rebuild](https://www.sqlite.org/lang_altertable.html#otheralter), leave transaction control to the runner. Foreign key actions are suspended during migrations, so write any intended changes to child rows explicitly.

1. Record the definitions of affected indexes, triggers and views from [`sqlite_schema`](https://www.sqlite.org/schematab.html). Include views and triggers on other tables that reference the table being rebuilt.
2. Create the replacement and copy the rows. Drop dependent views and triggers that would refer to a missing table during the swap. Drop the old table and rename the replacement.
3. Recreate the indexes, views and triggers in dependency order, adapting their definitions to the new schema. Test that the views still work, new writes fire the triggers and existing child rows survive. A clean foreign key check alone missed the lost history in [#251](https://github.com/Mosaic-Labs-Dev/vanilla/issues/251).

Before committing each pending file, [the runner](database.ts) runs [`PRAGMA foreign_key_check`](https://www.sqlite.org/pragma.html#pragma_foreign_key_check) across the entire main database. If even one orphan remains, including one left by another tool in an unrelated table, the runner rolls back that file and its ledger entry and stops before later migrations. The error names the migration file and the first reported child table. It omits the row identifier. Run `PRAGMA foreign_key_check` to inspect pre-existing violations. Violations introduced by the failed file disappear on rollback, so reproduce those on a test copy and inspect them before rollback.

## Recording a study attempt

Use `AttemptStore` from `@vanilla/core` with the same `openDatabase` connection as `TutorLog`. Pass the current learner ID to every call.

## History order

Read chat answers and explicit attempts in insert order. Every learner has separate streams for questions, answers and notes. Leave `event_position` to the database on insert. The latest question and the most recent duplicate check use the same order even across connections and restarts.

`addAnswer` reserves the SQLite writer before reading, subject to the connection's lock wait. Inside your transaction it uses a savepoint. If you need several writes to succeed together, start with `BEGIN IMMEDIATE` before reading the latest question. A stale read in a deferred transaction can still fail on write. Roll back the outer transaction and recheck which question was answered. Retrying an entire tool request requires [separate handling](https://github.com/Mosaic-Labs-Dev/vanilla/issues/250).

[Migration 0078](../../migrations/0078_chat_event_order.sql) leaves earlier positions null. They sort first by UTC creation time then UUID, with the original order of exact ties unknown. Avoid assuming a single order across streams. See [ADR-0089](../../../../docs/decisions/0089-chat-event-order.md) for trade-offs.

## Saving an attempt

1. Call `startSession(learnerId)` to get the session ID. `sessions(learnerId)` shows a null end time while the session is open.
2. For an existing question, register each [rubric part](../queue/types.ts) once with `addRubricPart(learnerId, questionId, part)`. A numerical part keeps its rule ([ADR-0099](../../../../docs/decisions/0099-numerical-criteria.md)), and `rubricParts` returns it. Use `rubricParts(learnerId, questionId)` to look up each item's part ID. Two questions can test the same item with different criteria.
3. Call `addAttempt(learnerId, { sessionId, questionId, response, partMarks })` once per submission. Each entry in `partMarks` identifies its `rubricPartId` and `score` (share earned). It can also carry `markingConfidence`, `feedback` and a `misconception`. The answer and its parts save together. A repeated submission gets a new ID even when the response text is identical.
4. Use `attempts(learnerId)` for the history, including chat answers, and `partMarks(learnerId, answerId)` for one answer's results. Call `endSession(learnerId, sessionId)` when study ends.
5. `testedItemIds(learnerId)` lists the items any part mark covers. Pass it with the map's items to `testedShare` for the share of items tested per topic and overall ([ADR-0040](../../../../docs/decisions/0040-show-share-of-items-tested.md)).

On the answer, supply only observed `responseTimeMs`, `marks` (awarded points), `markingConfidence` and `guessing`. Missing fields read back as null. The store does not calculate totals, infer timings or apply a confidence weight. See [A11](../../../../docs/parameters.md#a11) for units and [ADR-0076](../../../../docs/decisions/0076-attempt-ownership.md) for migration and rollback.

## Moving a learner to another machine

Use `exportLearnerFile(db, learnerId, path)` to write one JSON file from a
single SQLite snapshot. It contains the learner row, all rows with that
`learner_id` and the list of migrations. Other students' rows stay out
([ADR-0006](../../../../docs/decisions/0006-per-student-data-only.md)).
The file contains private data including answers, notes, marks and the SQLite
map. Keep it on the learner's own machines. The writer uses owner-only
permissions where supported and refuses to overwrite a file.

Import only trusted files. For a self-hosted student the file includes key
digests and revocations as of export. Keys active then will also work at the
destination. Revoke unwanted keys before exporting. Never restore a stale
copy to a live server.

`importLearnerFile(db, path)` adds one learner alongside existing learners
and returns their ID. Both machines must use the same migrations. A mismatch
raises `SchemaMismatchError`. Import rejects duplicate learners, missing or
unknown tables or columns, foreign rows and broken references. The entire
import commits or rolls back together. The object forms are `exportLearner`
and `importLearner`. Every data table except `learners` must have a
`learner_id` column.

With several local learners in one database, set `VANILLA_LOCAL_LEARNER_ID`
to the ID returned by import or the original learner's ID and restart the
local app. With the variable unset, `new TutorLog(db).localLearners()` lists
the eligible IDs. The app refuses ambiguous selection. Active and revoked
HTTP key holders are ineligible. A sole local learner works as before.

The development JSON course files are separate from SQLite and excluded
from the export. Use the selected learner's own `VANILLA_DATA_DIR` and point
`VANILLA_DB_PATH` at the destination SQLite file. Keep each local learner's
course folder private.

## Question reviews

Use `new QuestionReviews(db, learnerId)` with the [checked question path](../questions/README.md).
`list()` reads that learner's [private review records](../../migrations/0012_question_reviews.sql).
Each contains a review ID, format, chosen item IDs, UTC creation time and
[fixed reasons](../questions/question-review.ts). Empty reasons indicate a pass.
No prompt, key, source, response or provider error is stored. Deleting the learner
deletes their reviews. A review ID is separate from the question ID assigned
[on display](generated-questions.md).

Run the review outside a transaction. The store requires a single committed
insert before releasing a question. It throws if a caller's transaction could
roll back the review or SQLite ignores the insert.

## Concurrent file access

Use `openDatabase(path)` for each process. It waits for short lock conflicts, enables WAL and foreign keys, and checks each pending migration again under a write lock. [C70](../../../../docs/parameters.md#c70) is the installation default in [tunables.yaml](../../tunables.yaml). It applies before a learner is known. Each wait blocks the calling thread, and sustained contention can still fail. If another process is holding a long transaction, let it finish before retrying startup. Keep the database, WAL and migration ledger together.

For a connection you create yourself, `migrate(db)` preserves your busy policy. The write lock protects migration order only. Use transactions where application operations need several statements to succeed together. See [ADR-0083](../../../../docs/decisions/0083-sqlite-contention.md).

## Recording lesson reviews

`LessonReviews` keeps each review of a generated text lesson
([#404](https://github.com/Mosaic-Labs-Dev/vanilla/issues/404)) in
`lesson_reviews`: learner, item, verdict, the problems as JSON and the time.
A dropped lesson is never shown, so its row is the only record of why. See
[Reviewing a lesson](../questions/README.md#reviewing-a-lesson-against-its-source).

## Recording contested marks

`ContestedMarks` keeps a learner's contest of a mark
([#146](https://github.com/Mosaic-Labs-Dev/vanilla/issues/146)) in
`contested_marks`: learner, question, answer, the learner's reason if they gave
one, and the time. A contest covers the whole answer, not one rubric part
([#715](https://github.com/Mosaic-Labs-Dev/vanilla/issues/715)). An answer is
flagged once; contesting it again returns the first contest. The answer and its
part marks are never changed, and nothing re-marks or discounts the attempt:
what a contest does to the student model is open research
([#489](https://github.com/Mosaic-Labs-Dev/vanilla/issues/489)). Deleting the
learner or the answer deletes the contest.

## Resuming an extraction

Pass `new ExtractionCheckpoints(db, learnerId)` as the `checkpoints` option of `extractMap` ([#137](https://github.com/Mosaic-Labs-Dev/vanilla/issues/137)). Each model-backed step (classify, syllabus, lecture items, merge, links, inferred syllabus, past papers) stores its checked output under a SHA-256 of the step name and everything it read: the file's name and page text, upstream results, the tunable values, and the step's system prompts and reply schemas. A rerun with the same inputs skips the step; changed content under the same file name, or a changed upstream result, recomputes that step and everything after it.

- Rows are separate from the published course and belong to one learner; deleting the learner deletes them.
- Confirmations (file kinds, an inferred syllabus) are always asked again. Only model output is reused.
- A reply that fails its checks (ungrounded passages, overlapping paper parts) is not stored, so a rerun asks the model again.
- A check across stored outputs that fails (no lecture items at all, overlapping item IDs, the final course map check) deletes every row the run used, so a retry asks the model again instead of replaying the rejected replies.
- An inferred syllabus is kept only once the student accepts it. A declined or cancelled one is inferred again on retry.
- The web upload treats reading and writing checkpoints as optional: if the database can't be opened or is locked by another process, the step runs without them, and a failed open is tried again on the next use. A failed delete fails the upload, because the rejected reply would otherwise be replayed on retry.
- An update that changes a prompt or reply schema misses the old rows. A change to the code that checks or reshapes a reply does not; it needs a `CHECKPOINT_VERSION` bump in `extraction/checkpoints.ts`.
- `force: true` reruns every step and replaces the stored rows. It does not allow replacing a saved course.
- Rows are kept after a successful upload. No retention period is set.
- A crash between a model reply and its row being written repeats that one call on resume.

## Deleting a learner

`TutorLog.deleteLearner(id)` deletes every row that belongs to the learner. Every connection runs with `secure_delete = ON`, so SQLite overwrites the deleted content as it removes it, and the write-ahead log is then checkpointed and truncated. The file is not rebuilt ([ADR-0149](../../../../docs/decisions/0149-learner-deletion-overwrites-in-place.md)).

This does not reach backups, exports or uploaded originals made before the delete, or free pages left by a version from before secure deletion was turned on. If another connection holds a read open, the rows are deleted but the call throws because the log can't be emptied yet; call it again with the same ID once readers have finished.
