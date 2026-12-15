# ADR-0069: Store everything in one SQLite file, with conventions that port cleanly to Postgres

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The skeleton keeps each student as one JSON file behind a `Store` interface ([ADR-0049](0049-typescript-monorepo-shared-core.md)). That was fine for a prototype, but the shape isn't systematic: maps, answers and model state are nested blobs with no history, no versioning and no way to query across them.

For now Synapse runs locally or self-hosted only ([ADR-0068](0068-local-and-self-hosted-only-for-now.md)): the standalone app, a local MCP server for Claude Desktop and Claude Code, or a self-hosted MCP server. A hosted multi-user server may come later. If it does, its data would most likely move to a server database such as Postgres, and nothing should get mixed up in the move. The storage choice is also issue #9.

## Decision (proposed)

### 1. One SQLite file per installation

- All data lives in **one SQLite database file**: the extraction map, the student model, the questions and the answers.
- The **standalone app and the MCP server use the same store code** from the shared core ([ADR-0064](0064-share-everything-thin-platform-adapters.md)). Each gets a different file path from its own settings; neither has its own storage code.
- **Self-hosted MCP servers use SQLite too**, as a file on that server's disk. Self-hosting serves one person or a small group, which SQLite handles well. Postgres only matters for a hosted server with many users ([ADR-0068](0068-local-and-self-hosted-only-for-now.md)).
- Turn on **WAL mode** and **foreign keys** when opening the file.

### 2. Conventions that make a later move to Postgres clean

- **IDs are globally unique strings, never auto-increment counters.** Use **UUIDv7**, which is time-ordered so indexes stay efficient. Rows from two installations can then be combined without clashing.
- **Every learner-owned row carries a `learner_id`**, even though a local install has one learner. A local install creates its learner ID on first run. A shared server can then hold many learners with no re-keying.
- **Every row has `created_at` and `updated_at`**, stored as **ISO 8601 text in UTC** with a trailing `Z`. Never store local times.
- **Portable column types only**, using SQLite **STRICT** tables so the types are enforced:

  | Meaning | SQLite (STRICT) | Postgres |
  |---|---|---|
  | ID | `TEXT` | `uuid` |
  | Whole number | `INTEGER` | `bigint` |
  | Real number | `REAL` | `double precision` (Postgres `real` is only 4 bytes, so don't map to it) |
  | Text | `TEXT` | `text` |
  | Time | `TEXT`, ISO 8601 UTC | `timestamptz` |
  | True or false | `INTEGER`, 0 or 1, with a check | `boolean` |
  | Small structured value | `TEXT` holding JSON | `jsonb` |

- **No SQLite-only tricks**: no `rowid` as an ID, no relying on loose typing, and no `AUTOINCREMENT`.
- **Schema versions and migrations.** A `schema_migrations` table records each applied migration by number and time. Migrations are numbered SQL files in the repo, applied in order on start-up, and never edited once merged. A Postgres set of the same migrations is written only when a hosted server is actually built.
- **Deleting a learner** removes every row with their `learner_id` (the export and delete path in [ADR-0006](0006-per-student-data-only.md)). **Export** writes those rows out as JSON.
- **JSON columns only for small values that are always read whole**, such as multiple-choice options. Anything we query or join on gets real columns.

### 3. The schema, first version

Every table below except `learners` and `schema_migrations` has `id`, `learner_id`, `created_at` and `updated_at`.

**The map, from extraction ([ADR-0050](0050-extraction-pipeline.md)):**
- `courses`: a course the learner is studying.
- `exams`: the exam date and how much each exam counts ([ADR-0045](0045-exam-date-optional.md), [ADR-0056](0056-several-exams-add-up.md)).
- `source_files`: each uploaded file, with its kind (lecture, supervision, past paper, syllabus, other), year, the "save for timed revision" flag ([ADR-0044](0044-reserve-past-papers-use-isomorphs.md)) and a content hash. The files themselves stay on disk; the database holds their path and hash.
- `topics`: the topic outline, with a parent for subtopics and the prior share for topic weights ([ADR-0059](0059-topic-weights-bayesian-update.md)).
- `items`: label, topic, source file, place in the source, source quote, example question, and a status (active, or merged into another item).
- `item_links`: from item, to item, kind (prerequisite, or learn together), confidence, stated or inferred, and an either-or group.
- `item_merges`: the merge log, with both IDs, score, reason and an undone time ([ADR-0018](0018-merge-cautiously.md)).
- `paper_parts` and `paper_part_items`: each past-paper part with its marks, and the items it tests, with a primary flag.

**Questions and answers:**
- `questions` and `question_items`: format, prompt, options, correct option, estimated difficulty, where it came from (generated, or an isomorph of a paper part), and its Q-matrix row ([ADR-0027](0027-generate-questions-from-chosen-items.md)).
- `rubric_parts`: one part per item ([ADR-0039](0039-per-item-marking.md)).
- `sessions`: start and end times.
- `answers`: the response, response time, marks, marking confidence ([ADR-0043](0043-scale-updates-by-marking-confidence.md)) and the guessing flag.
- `answer_part_marks`: marks per rubric part, with any misconception noted.

**The student model:**
- `item_abilities` and `topic_abilities`: mean and uncertainty ([ADR-0010](0010-student-model-irt.md), [ADR-0011](0011-uncertainty-tracking.md)).
- `fsrs_states`: stability, difficulty, last review and due time.
- `reviews`: the FSRS review log, kept in full so the forgetting weights can be re-fitted from the learner's own history (B6).
- `misconceptions`: per item, with first and last seen.
- `tunable_overrides`: learned and manual values per tunable ([ADR-0048](0048-tunables-guardrails.md)).
- `notes`: free-text notes on an item or the course.

## Alternatives considered

- **Keep the JSON files:** no new dependency, but no history, no querying, and every save rewrites the whole file.
- **Postgres from the start:** ready for a hosted server, but every local user and self-hoster would have to run a database server, for a hosted service that may never be built.
- **A document store, or IndexedDB in the app:** no fixed schema to plan for, but harder to move into a relational server database later, and different code per platform.

## Consequences

- The `Store` interface moves from loading and saving one whole blob to reading and writing rows. Code that uses it changes once.
- Each schema change is a numbered migration, and old ones are never edited.
- **Backups and Docker for self-hosters:** in Docker, the database file must sit on a **named volume or a bind mount**, or it is lost when the container is replaced. The self-hosting guide should say so. Back up with SQLite's online backup or `VACUUM INTO` while the server runs, not by copying the file, because a copy taken mid-write can be broken.
- **Open:** which SQLite library to use. `node:sqlite` is built into Node but is still marked a release candidate in Node's docs. The common alternative, `better-sqlite3`, needs a native build. That is a judgement for whoever builds it.
- **Open:** whether to define the schema once in TypeScript and generate SQL for both databases, or to write SQL by hand per database. This only matters once a Postgres server is built.
- The schema above is a first guess from the current design. Expect changes as extraction and the student model are built.

## Sources

- SQLite, Appropriate Uses For SQLite (application file format; small multi-user sites): https://www.sqlite.org/whentouse.html
- SQLite, STRICT tables (allowed types: INT, INTEGER, REAL, TEXT, BLOB, ANY): https://www.sqlite.org/stricttables.html
- SQLite, Write-Ahead Logging: https://www.sqlite.org/wal.html
- SQLite, Foreign key support: https://www.sqlite.org/foreignkeys.html
- SQLite, Online backup API: https://www.sqlite.org/backup.html; `VACUUM INTO`: https://www.sqlite.org/lang_vacuum.html
- RFC 9562, UUIDs, including the time-ordered UUIDv7: https://www.rfc-editor.org/rfc/rfc9562
- RFC 3339, date and time on the internet (ISO 8601 profile, UTC with `Z`): https://www.rfc-editor.org/rfc/rfc3339
- PostgreSQL, UUID type and `uuidv7()`: https://www.postgresql.org/docs/current/datatype-uuid.html, https://www.postgresql.org/docs/current/functions-uuid.html
- PostgreSQL, JSON types (`jsonb`): https://www.postgresql.org/docs/current/datatype-json.html
- Node.js, `node:sqlite` (stability 1.2, release candidate): https://nodejs.org/api/sqlite.html
- Docker, Volumes: https://docs.docker.com/engine/storage/volumes/
- The table list and SQLite for self-hosting: team judgement, no source.
