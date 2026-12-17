# ADR-0148: Refuse a new migration numbered below a recorded version

- **Status:** Accepted
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The migration runner applies every numbered SQL file whose version is missing from `schema_migrations`. Within one run it goes in number order, but across releases it did not: a database that had already applied 0007 would apply a newly merged 0003 after it, while a fresh install applies 0003 first. [#505](https://github.com/Mosaic-Labs-Dev/vanilla/issues/505) reproduced this with Node's SQLite: the same recorded versions (1, 3 and 7) gave different data, and real branch SQL gave a different column order ([reproduction](https://github.com/Mosaic-Labs-Dev/vanilla/issues/505#issuecomment-7770635486)). Nothing reported the difference. [ADR-0069](0069-sqlite-store-portable-to-postgres.md) requires ordered migrations that are never edited once applied.

[#507](https://github.com/Mosaic-Labs-Dev/vanilla/issues/507) set out three options:

1. Keep applying any pending file on each startup.
2. Refuse a newly found lower number before running any pending file.
3. Check the order of new files at review time only.

## Decision

Option 2.

- Before running any pending file, the runner reads the highest recorded version. If a pending file is numbered below it, startup stops with `MigrationOrderError`, which names the file, its version and the highest recorded version, and states the recovery path below. No pending file runs, and the ledger, schema, data and the connection's foreign-key setting are unchanged.
- The runner checks again inside each file's write transaction, so a higher version committed by another opener in the meantime is also caught.
- Gaps with no pending file are allowed. Versions already recorded are skipped as before, even when an older runner applied them out of order. No receipt in `schema_migrations` is ever deleted or rewritten.
- Two files with the same number are still refused by the separate duplicate check ([#536](https://github.com/Mosaic-Labs-Dev/vanilla/issues/536)); this decision does not change it.
- A new migration takes a number above the highest migration on `dev`.

## Recovery path

When startup refuses a lower file:

1. Keep the database file. Don't edit `schema_migrations` or delete the file to get past the error.
2. Return to the previous Vanilla version, which opens the same database as before.
3. Report the error. The fix is a release in which the new file is renumbered above the highest recorded version. Renumber only a file that no database has applied yet; renaming an applied file can run the same SQL twice ([#505](https://github.com/Mosaic-Labs-Dev/vanilla/issues/505#issuecomment-7770635486)). A file that some databases have already applied needs a tested upgrade for each history instead.

The same steps are in [`packages/core/src/db/README.md`](../../packages/core/src/db/README.md#migration-order).

## Alternatives

- **Option 1, keep applying late files:** accepts every history but lets the same recorded versions describe different stores, silently.
- **Option 3, review-time check only:** catches a late file against `dev` but cannot protect a database that already carries receipts from another branch or release.

## Consequences

- A branch that adds a migration below the highest one on `dev` cannot be opened against a database that has the higher version. Open pull requests with lower numbers (such as 0003 in [#235](https://github.com/Mosaic-Labs-Dev/vanilla/pull/235), 0005 in [#278](https://github.com/Mosaic-Labs-Dev/vanilla/pull/278) and 0014 and 0015 in [#636](https://github.com/Mosaic-Labs-Dev/vanilla/pull/636)) must be renumbered above the highest merged migration before they merge.
- A developer switching between branches can hit the refusal. The database is left unchanged, so switching back works.
- The check cannot detect a file whose contents changed under a number that is already recorded.

## Withdrawal

Revert only the order check, its tests and this guidance, and mark this ADR superseded. Keep every migration file and receipt. Without the check, a lower-numbered file can again run after higher ones.
