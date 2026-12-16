# ADR-0076: Check learner ownership when storing attempts

- **Status:** proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending [#200](https://github.com/Mosaic-Labs-Dev/vanilla/issues/200)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0006](0006-per-student-data-only.md) keeps each learner's data separate. [Migration 0001](../../packages/core/migrations/0001_learners_questions_answers_notes.sql) checks that the learner and question exist independently. An answer can therefore reference someone else's question. For [#95](https://github.com/Mosaic-Labs-Dev/vanilla/issues/95), a part mark must also belong to the question that was answered.

## Decision

Use composite foreign keys in the shared store. An answer references its learner's question and, when supplied, that learner's session. Each part mark references both the answer and a rubric part through the same learner and question. A question has at most one rubric part for each item, as in [ADR-0039](0039-per-item-marking.md).

Rebuild the answers table inside the [migration transaction](../../packages/core/src/db/database.ts). Copy all original fields before switching tables. Leave missing observations null for old answers and new chat writes. Abort the upgrade if any link is inconsistent. A person must establish ownership before retrying.

## Alternatives considered

- Application checks alone leave other writers free to bypass the rule.
- Triggers would need matching rules for every change to a link or its parent.

## Consequences

The upgrade needs temporary space for a second copy of the answers and permanent space for indexes. A failed migration leaves the original rows and migration ledger intact. After a successful upgrade the previous chat code can still use its named columns. Keep the upgraded database when rolling back application code and use a later migration for schema changes. See [#200](https://github.com/Mosaic-Labs-Dev/vanilla/issues/200) for rollback steps.

## Sources

- [ADR-0069, storage conventions and schema](0069-sqlite-store-portable-to-postgres.md)
- [SQLite composite foreign keys](https://www.sqlite.org/foreignkeys.html#fk_composite) and [table changes](https://www.sqlite.org/lang_altertable.html#otheralter)
- [Issue review and reproduction on 0001](https://github.com/Mosaic-Labs-Dev/vanilla/issues/95)
