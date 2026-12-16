# ADR-0075: Prototype the standalone desktop app with Electron

- **Status:** Proposed (pending human review in [#207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207))
- **Date:** 2026-12-16
- **Deciders:** Pending review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The [standalone app](https://github.com/Mosaic-Labs-Dev/vanilla/issues/87) needs to run locally on Windows, macOS and Linux. It shares the tutor screens and TypeScript core with MCP ([ADR-0064](0064-share-everything-thin-platform-adapters.md)). The [store](../../packages/core/src/db/database.ts) already opens SQLite through Node and reads migration files from disk ([ADR-0069](0069-sqlite-store-portable-to-postgres.md), proposed [ADR-0070](0070-node-sqlite-library.md)).

## Decision

We will prototype **Electron** with the core in a Node utility process. The host will own the window and settings and validate requests from a sandboxed renderer. The renderer will present the shared screens without direct Node access or a way to retrieve a stored key. Keep data local and use the student's own provider for model calls ([ADR-0016](0016-extraction-on-students-own-model.md), [ADR-0068](0068-local-and-self-hosted-only-for-now.md)).

The [Linux probe](../research/125-desktop-shell.md#what-the-store-actually-needs) successfully migrated and reopened a synthetic database and loaded tunables inside a headless Electron utility process. Packaged compatibility on all three platforms is **unverified**.

## Alternatives considered

- **Tauri with a bundled Node sidecar** could reduce installed size. It also needs a per-target executable and a Rust-to-Node communication path. Keeping the first prototype in one language is a judgement call.
- **A Tauri-specific Rust store** would duplicate the shared database logic required by ADR-0069.

## Consequences

Electron ships Chromium and requires ongoing runtime updates. Its built-in updater supports Windows and macOS. Linux needs a separate route. Before adoption, compare actual installed sizes, verify signed packages and updates, test unavailable credential stores and run shared accessibility checks. Revisit Tauri if it better satisfies these constraints. The [research note](../research/125-desktop-shell.md#host-and-release-trade-offs) sets out the tests and alternatives.

This proposal changes no runtime or distribution settings. To decline it, mark it and the index row rejected and retain the evidence. See [#207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207) for rollback after acceptance.

## Sources

- [Desktop shell comparison for #125](../research/125-desktop-shell.md), 2026-12-16. Includes measurements, limitations and the full source list.
- Electron contributors, v45.7.0, [process model](https://github.com/electron/electron/blob/v45.7.0/docs/tutorial/process-model.md) and [autoUpdater](https://github.com/electron/electron/blob/v45.7.0/docs/api/auto-updater.md).
- Tauri contributors, v2, [Node.js as a sidecar](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/learn/sidecar-nodejs.mdx).
