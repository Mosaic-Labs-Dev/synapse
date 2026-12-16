# 0120. Keep existing installations working under the Vanilla name

**Status** Proposed. [Decision #466](https://github.com/Mosaic-Labs-Dev/vanilla/issues/466) for the [rename](https://github.com/Mosaic-Labs-Dev/vanilla/issues/133).

## Context

[Local installations](0068-local-and-self-hosted-only-for-now.md) can have existing configuration and a [SQLite learner record](0069-sqlite-store-portable-to-postgres.md). Opening an empty file under a new name can make that history appear lost. The number of installed copies is unknown.

## Proposed behaviour

Use Vanilla in the interface and `@vanilla/*` for all private workspaces. The [compatibility test cases](../../packages/core/test/compatibility.test.ts) identify the four earlier keys and the previous database filename. Read [current settings](../../.env.example) first. For each path, treat absent, empty or whitespace-only values as unset and try the corresponding earlier setting. Preserve nonblank paths exactly. A blank example database setting must not hide an existing path. For provider and model, fall back only when the new key is absent.

An explicit database path takes precedence. Otherwise prefer `vanilla.db` in the data directory. Open the previous default in place if only it exists. If neither exists, use the new default. Do not move data or silently recover from inspection errors by choosing another database. MCP reports the selected location to local standard error and warns when both defaults exist without an explicit path. Keep paths out of protocol messages and shared logs. Select the intended file explicitly before resuming study.

Use the server name `vanilla`, the tool `vanilla_status` and the stylesheet URI `vanilla://ui/tokens.css`. Reconnect clients and update saved references. Keep the previous configuration names and filename isolated in the compatibility reader and regression tests. No dependency is published or account renamed by this change.

## Alternatives and withdrawal

Requiring every user to reconfigure before starting could hide an existing learner record. Moving a database on startup would change user files and complicate recovery. Read-only path selection avoids both problems but retains compatibility code.

To withdraw, revert the rename on a reviewed topic branch, regenerate the lockfile from the restored manifests, and reconnect clients. Before restarting, explicitly select the database and data directory in use with settings understood by the restored application. Keep every data file in place. To drop only the fallback later, first confirm that all supported installations use the new settings and an explicit or current database path.
