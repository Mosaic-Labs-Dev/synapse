# ADR-0070: Use Node's built-in node:sqlite for the store

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0069](0069-sqlite-store-portable-to-postgres.md) puts everything in one SQLite file but leaves the library open: Node's built-in `node:sqlite`, which Node's docs still mark a release candidate, or `better-sqlite3`, which needs a native build. The chat tutor tools (#52) are the first code to need the store.

## Decision

We will use **`node:sqlite`** (its `DatabaseSync` class).

- Migrations are numbered `.sql` files in `packages/core/migrations`, applied in order on start-up and recorded in `schema_migrations`, as ADR-0069 says.
- All SQL stays in a few small modules in `packages/core/src/db/`. Swapping to `better-sqlite3` later is a small change, because its API is close to `DatabaseSync`.

## Alternatives considered

- **`better-sqlite3`:** mature and fast, but a native module. It needs a compiler or a matching prebuilt binary on every machine, which is the kind of setup step that trips up students and contributors, especially on Windows and WSL.
- **An ORM or query builder:** hides SQL, but adds a dependency and a layer newcomers must learn, for a handful of tables.

## Consequences

- No extra dependency, and nothing to compile.
- Needs Node 22.13 or later; the repo already requires Node 24.
- `node:sqlite` is still a release candidate, so its API could change. Keep its use confined to `packages/core/src/db/`, and pin the Node version in CI.

## Sources

- Node.js `node:sqlite` documentation (stability 1.2, release candidate): https://nodejs.org/api/sqlite.html
- better-sqlite3: https://github.com/WiseLibs/better-sqlite3
- The choice itself: team judgement, no source.
