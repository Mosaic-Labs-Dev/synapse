# ADR-0082: Read the local learner from SQLite during the map transition

- **Status:** proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A11](../parameters.md#a11), [B6](../parameters.md#b6), unchanged

## Context

The [JSON store](../../packages/core/src/store/json-file-store.ts) bundles a learner, map and queue. [#93](https://github.com/Mosaic-Labs-Dev/vanilla/issues/93) moves learner reads before [map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148) and [legacy import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149).

## Decision

Use the [local learner UUID](../../packages/core/src/db/tutor-log.ts) for the web development alias `dev` and MCP alias `local` in their respective installations. Refuse an ambiguous local alias when the database contains several learners. Keep the optional exam date on the learner until courses have exams. Keep ability and FSRS rows per item, and override rows per tunable and source. Manual and learned entries can coexist. Only the small override value uses JSON inside SQLite.

Explicit submissions use the [session and attempt store](../../packages/core/src/db/attempt-store.ts) on the same connection. Each submission has its own identity. For a complete [marking result](0074-marking-result.md), match the supplied item IDs to that question’s stored rubric before writing. Overall marks and confidence remain separate observations. Chat tools without session IDs retain [their existing retry rule](0076-attempt-ownership.md). Neither path estimates missing measurements.

Read only map and queue fields from legacy files for status. Warn when a legacy file is present. Leave it unchanged. Keep model data out of public status responses.

## Alternatives considered

- Loading the entire legacy record makes a stale learner schema block map access.
- Ignoring every file hides existing maps. Automatic import bypasses the dry run in #149.

## Consequences

Old JSON learner state remains on disk and needs explicit import before it contributes to study. Until then, SQLite can have an empty model alongside a populated legacy map. Keep both when reverting the adapters. [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) covers rollback and how to review this boundary.

## Sources

- [Current learner record](../../packages/core/src/learner/types.ts) and [override precedence](../../packages/core/src/tunables/tunables.ts)
- [ADR-0064, shared core](0064-share-everything-thin-platform-adapters.md) and [ADR-0069, storage conventions](0069-sqlite-store-portable-to-postgres.md)
- [SQLite upsert](https://sqlite.org/lang_upsert.html) and [savepoints](https://sqlite.org/lang_savepoint.html)
