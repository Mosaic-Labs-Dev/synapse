# 0119. Refuse a new migration below a recorded version

**Status** Proposed, pending [#507](https://github.com/Mosaic-Labs-Dev/vanilla/issues/507). Applies to [#505](https://github.com/Mosaic-Labs-Dev/vanilla/issues/505) under [ADR-0069](0069-sqlite-store-portable-to-postgres.md).

## Context

Sorting one directory at startup cannot ensure order across releases. In the [issue reproduction](https://github.com/Mosaic-Labs-Dev/vanilla/issues/505#issuecomment-7770635486), a fresh database ran an addition before a doubling. Another database ran the same files in the opposite order and stored a different result with the same version numbers. The real branch SQL changed column order. The probe found no lost records.

## Decision proposed

Skip recorded versions. Before running each pending file, check the highest recorded version in its transaction. Refuse a lower version and identify the file and recorded version. Allow gaps without a pending file. Leave the ledger, learner data and original foreign-key setting intact on refusal. Do not renumber an applied migration or infer permission to run it again.

A review-only check would miss databases from another branch. Automatically applying late files assumes that their effects commute. The runtime check trades startup availability for detection before potentially irreversible work. It cannot detect a changed file under an already recorded number.

## Compatibility and withdrawal

The dev ledger contains 1, 2, 4, 6 and 7. [#235](https://github.com/Mosaic-Labs-Dev/vanilla/pull/235) proposes 3 and [#278](https://github.com/Mosaic-Labs-Dev/vanilla/pull/278) proposes 5. Neither lower file is safe to introduce unconditionally. Renaming alone also fails if an earlier build already recorded that SQL. Keep both changes on hold until maintainers check for existing receipts and test a compatible path for every supported history. A database from #278 with versions 1, 2 and 5 will refuse the existing 4 on dev even if neither pending branch lands. A database from #235 with versions 1, 2 and 3 can apply 4, 6 and 7 but will then refuse 5. Check these paths before enabling the guard. On refusal preserve the database and return to the exact compatible build and branch pending review.

To withdraw, revert only the order check, its tests and guidance and retire this proposal. Preserve migration files and receipts. The original runner can execute a previously unseen lower version again.
