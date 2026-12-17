# A desktop shell for the shared Node core

[Research question #125](https://github.com/Mosaic-Labs-Dev/vanilla/issues/125) · [Decision review #207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207) · 2026-12-16

**Prototype Electron first.** Electron supplies a Node process for the TypeScript core. Tauri can use the same screens, ship Node separately and offer a signed AppImage update on Linux. It may also use less disk space. For the first prototype, we prioritise running the shared store without packaging a separate runtime or building a Rust-to-Node protocol. That trade-off is a judgement, with **moderate** confidence. A complete installer comparison could change it. See [proposed ADR-0075](../decisions/0075-desktop-shell.md).

## What the store actually needs

At [816acca](https://github.com/Mosaic-Labs-Dev/vanilla/tree/816accaa7a6ecfb7edf398a65252d771eece02e3), [core](../../packages/core/src/index.ts) exports the [SQLite store](../../packages/core/src/db/database.ts) and [tunable loader](../../packages/core/src/tunables/tunables.ts). They import `node:sqlite` and filesystem APIs and resolve migrations and YAML relative to the compiled modules. A browser component alone cannot run that path. [ADR-0069](../decisions/0069-sqlite-store-portable-to-postgres.md) calls for one store implementation. [ADR-0070](../decisions/0070-node-sqlite-library.md) is still proposed, though the code already uses `DatabaseSync`.

On Debian 13 x64, the same probe passed under **stock Node 24.23.0**, **Electron 45.7.0 in Node mode** and **a headless Electron utility process**. Each reported Node 24.23.0, SQLite 3.54.1, migration 1 and 43 tunable IDs. All enabled WAL and foreign keys and returned the synthetic answer after reopening the database. Strong evidence for the tested checkout only. One completed probe per configuration, with no packaged app, Tauri IPC, keychain or renderer test.

<details>
<summary>Reproduce the store probe with synthetic data</summary>

On the revision above, run `npm ci` and `npm run build` with Node 24. The example uses the current package name. To reproduce the earlier run, replace `@vanilla/core` with the `name` in [that revision’s core manifest](https://github.com/Mosaic-Labs-Dev/vanilla/blob/816accaa7a6ecfb7edf398a65252d771eece02e3/packages/core/package.json#L2). Save this as `probe.mjs` outside the checkout. From the repository root, pipe it to the verified executables with `/path/to/node --input-type=module < /path/to/probe.mjs` and `ELECTRON_RUN_AS_NODE=1 /path/to/electron --input-type=module < /path/to/probe.mjs`. Each run creates a fresh test directory under the OS temporary directory.

```js
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadTunables, openDatabase, TutorLog } from "@vanilla/core";

const path = join(mkdtempSync(join(tmpdir(), "shell-")), "test.db");
let db = openDatabase(path);
assert.equal(db.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
const log = new TutorLog(db);
const id = log.localLearner();
assert(log.addAnswer(id, "2+2", "4"));
db.close();
db = openDatabase(path);
assert.equal(new TutorLog(db).answers(id)[0].answer, "4");
console.log(process.versions.node, process.versions.sqlite,
  db.prepare("SELECT version FROM schema_migrations ORDER BY version").all(),
  (await loadTunables()).ids().length);
db.close();
```

To test the utility process, put `probe.mjs`, `test.mjs` and `app.cjs` in a temporary directory with an empty `userData` subdirectory and a `node_modules` symlink to the built workspace dependencies. Run `/path/to/electron --ozone-platform=headless /path/to/app.cjs` without `ELECTRON_RUN_AS_NODE`.

```js
// test.mjs
import "./probe.mjs";
process.parentPort.postMessage("probe passed");
```

```js
// app.cjs
const {app, utilityProcess} = require("electron");
app.disableHardwareAcceleration();
app.setPath("userData", __dirname + "/userData");
app.whenReady().then(() => {
  const worker = utilityProcess.fork(__dirname + "/test.mjs");
  worker.once("exit", code => {
    console.error("Utility exited before acknowledgement", code);
    app.exit(1);
  });
  worker.once("message", result => {
    console.log("Utility message", result);
    worker.removeAllListeners("exit");
    app.exit(result === "probe passed" ? 0 : 1);
  });
});
```

The first restricted environment could not launch Chromium's sandbox. On a host supporting the sandbox, earlier harnesses hung waiting for the child to exit or treated a normal shutdown as failure. The harness above received the acknowledgement and exited successfully. D-Bus warnings remained, so this gives no evidence about desktop services.

</details>

## How much ships?

These are **component sizes in bytes**. Only the Electron ZIP column measures a download. The other columns describe uncompressed files. No complete Vanilla installer exists in this comparison.

| Target | Electron ZIP | Electron ZIP contents | Tauri Hello World executable | Stock Node executable | Tauri example + Node (sum) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Windows x64 | 158,514,720 | 374,947,068 | 2,876,928 | 91,011,912 | 93,888,840 |
| macOS arm64 | 121,020,017 | 270,381,534 | 2,869,104 | 122,786,048 | 125,655,152 |
| Linux x64 | 124,016,222 | 287,441,311 | 3,109,480 | 126,911,176 | 130,020,656 |

The Tauri example used nightly Rust to rebuild the standard library (`-Z build-std`). Its release profile optimises for size (`opt-level = "s"`), enables link-time optimisation and strips symbols. A default application build may be larger. No paired default build was measured. See source 3.

The sum is an estimate for a bare Tauri example plus a stock Node executable. It omits sidecar integration and the system WebView. Tauri's [Windows installer guide](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/distribute/windows-installer.mdx#webview2-installation-options) estimates about 127 MB extra for an offline WebView2 installer when needed. Electron includes Chromium and ancillary files that a packager might prune. These are different bundles. Their difference cannot predict end-user savings.

Both hosts need the same screens, core, dependencies, migrations, tunables and an embedding strategy. On the tested revision, the core package measured 361,106 unpacked bytes including migration 0001 and `tunables.yaml`, excluding dependencies. To reproduce the measurement, run `npm pack --dry-run --json -w ./packages/core`. The [current embedder](../../packages/web/src/embedder-local.ts) runs in the web adapter. Include the target's native ONNX runtime in the comparison if packaging that path, and count the model cache separately. [ADR-0073](../decisions/0073-local-embedding-model.md) describes a first-use download. Test cold and warm caches separately before promising offline extraction.

## Host and release trade-offs

**Electron.** Keep the UI in a sandboxed renderer with context isolation and no Node integration. The host can validate each sender and request and give the renderer a small set of study operations. A Node utility process can run the shared store off the window's event loop. This still needs IPC and supervision. Check native libraries against the shipped runtime, and put writable files outside the read-only app archive. See source 4.

**Credentials on Linux.** Electron 45.7.0 documents two separate `safeStorage` fallback paths. The deprecated synchronous API can use `basic_text`, which encrypts with a hardcoded password. Electron plans to remove the synchronous API in version 46. The asynchronous API lists the Secret portal, Secret Service and a fallback provider when a secret service is unavailable. The [guide](https://github.com/electron/electron/blob/v45.7.0/docs/api/safe-storage.md#L37-L48) leaves that provider's protection unspecified. A successful encryption call alone cannot establish that the credential reached an OS store. For [#186](https://github.com/Mosaic-Labs-Dev/vanilla/issues/186), verify the backing store on each target and decline to persist the key if it cannot be verified. See source 5.

**Tauri 2.** Its Rust host can load the same UI in WebView2 (Windows), WKWebView (macOS) or WebKitGTK (Linux). Bundle the Node runtime for each target with the same core assets. A narrow request/response channel over standard I/O can keep the service local. This adds cross-language message validation, child restart and shutdown handling. Reimplementing the store in Rust would split the shared data path. See source 6.

**NW.js.** It packages Chromium and Node on Windows, macOS and Linux. A page can call Node directly, and the manifest can disable Node support. Direct page access would bypass the proposed boundary between the UI and local storage. With that access disabled, we would still need to demonstrate a separate service path to the core. Given the successful Electron utility-process probe, we limited the NW.js comparison to its documentation. Installed size, SQLite compatibility, update and signing routes for NW.js remain unverified. See source 9.

The following are candidate routes for [#128](https://github.com/Mosaic-Labs-Dev/vanilla/issues/128) and [#187](https://github.com/Mosaic-Labs-Dev/vanilla/issues/187). OS signing and checking an update are separate steps. No credentials, distribution service or automatic network checks are part of this proposal. See sources 5, 7 and 8.

| Target | Electron | Tauri 2 |
| --- | --- | --- |
| Windows | Sign the app and installer. Built-in updates use Squirrel.Windows or MSIX according to package format. | Sign the executable and installer. The updater plugin supports signed NSIS and MSI updates. Include the Node helper in release verification. |
| macOS | For direct distribution, sign and notarize the app. Squirrel.Mac updates require a signed app. | Use Developer ID signing and notarization for direct distribution, checking the sidecar too. The updater verifies a signed app archive. |
| Linux | No built-in updater. One option is Forge's RPM maker, OpenPGP package signing and verification, then distribution through a package manager. Confirm coverage of target distributions. | The updater plugin reuses the AppImage with a required `.AppImage.sig` signature. This gives Tauri a direct Linux update route. An optional embedded AppImage GPG signature needs separate verification. Check WebKitGTK availability and runtime compatibility. |

**Before committing to the host**, install comparable builds on clean systems for all three targets. Record download and installed bytes, missing prerequisites and first-use cache growth separately. Exercise a database upgrade and restart with the app directory read-only, real native dependencies, credential-store unavailability, signed updates and interruption recovery. Run the same shared screen with keyboard and screen reader checks ([#183](https://github.com/Mosaic-Labs-Dev/vanilla/issues/183)). Reconsider Tauri if Electron's footprint or packaging fails those checks and a Node sidecar passes them. If in-app updates on Linux matter more than keeping the host in TypeScript, test the AppImage updater alongside the sidecar before choosing.

## Evidence and limits

All sources were read on **2026-12-16**. These are engineering measurements, official documentation and source code. None is a peer-reviewed study of students. The upstream projects maintain their own tools and documentation, so their feature claims need independent package tests. Ratings apply to the specific claim in each entry.

1. **Electron contributors.** [Electron v45.7.0 release](https://github.com/electron/electron/releases/tag/v45.7.0), GitHub Releases, 2026-12-09. **Strong for archive sizes.** Downloaded one official `electron-v45.7.0-<target>.zip` per target (`win32-x64`, `darwin-arm64`, `linux-x64`). Checked SHA-256 against the [asset digests](https://api.github.com/repos/electron/electron/releases/tags/v45.7.0), used file length and the total from `unzip -l`. This measures archive entries, excluding filesystem allocation effects.
2. **Node.js contributors.** [Node.js v24.23.0 LTS](https://github.com/nodejs/node/releases/tag/v24.23.0), 2026-11-30, [downloads](https://nodejs.org/dist/v24.23.0/) and [checksums](https://nodejs.org/dist/v24.23.0/SHASUMS256.txt). **Strong for executable sizes.** Verified SHA-256 for `win-x64/node.exe` and the Linux x64 and Darwin arm64 `.tar.xz` archives. Counted bytes of `node.exe` or `bin/node` alone. These binaries model one sidecar option, excluding the bridge and JS resources.
3. **Tauri contributors.** [Benchmark results](https://github.com/tauri-apps/benchmark_results/tree/4b33fff54521e0dadc13d0d7e0cdd2f7daeadbd9), GitHub Actions, 2026-12-15, [workflow](https://github.com/tauri-apps/tauri/blob/11a0020358838c01dd66145d18341934c693cbb0/.github/workflows/bench.yml#L84-L90), [release profile](https://github.com/tauri-apps/tauri/blob/11a0020358838c01dd66145d18341934c693cbb0/Cargo.toml#L60-L67) and [measurement code](https://github.com/tauri-apps/tauri/blob/11a0020358838c01dd66145d18341934c693cbb0/bench/src/run_benchmark.rs). **Moderate for the example, weak for application size.** Read the final `binary_size.tauri_hello_world` entry in each `tauri-recent-{windows,macos,linux}.json`. One size-optimised nightly release build per target at the same revision, measured by file length. Excluded the repository's Electron series because its last entry dates to 2023.
4. **Electron contributors.** [Process Model](https://github.com/electron/electron/blob/v45.7.0/docs/tutorial/process-model.md), [utilityProcess](https://github.com/electron/electron/blob/v45.7.0/docs/api/utility-process.md), [Security](https://github.com/electron/electron/blob/v45.7.0/docs/tutorial/security.md), [ASAR](https://github.com/electron/electron/blob/v45.7.0/docs/tutorial/asar-archives.md) and [native modules](https://github.com/electron/electron/blob/v45.7.0/docs/tutorial/using-native-node-modules.md). Version 45.7.0 reference guides, GitHub. **Moderate.** Document Node utility processes, sandboxing and packaging constraints. The Linux probe covers a subset of this interface.
5. **Electron contributors.** [safeStorage](https://github.com/electron/electron/blob/v45.7.0/docs/api/safe-storage.md), [code signing](https://github.com/electron/electron/blob/v45.7.0/docs/tutorial/code-signing.md) and [autoUpdater](https://github.com/electron/electron/blob/v45.7.0/docs/api/auto-updater.md). Version 45.7.0 API and distribution guides, GitHub. **Moderate.** Describe platform-specific encryption providers, signing routes and updater support. They cannot establish successful credential access or signature verification on a particular installation.
6. **Tauri contributors.** [Process Model](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/concept/process-model.md), [Node.js as a sidecar](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/learn/sidecar-nodejs.mdx) and [Embedding External Binaries](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/develop/sidecar.mdx). Tauri v2 guides, GitHub snapshot 2026-12-15. **Moderate.** Explain system WebViews and per-target helpers. The short-lived example leaves the persistent database connection untested.
7. **Tauri contributors.** [Updater](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/plugin/updater.mdx), [Windows installers](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/distribute/windows-installer.mdx), [AppImage](https://github.com/tauri-apps/tauri-docs/blob/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/distribute/appimage.mdx) and [platform signing guides](https://github.com/tauri-apps/tauri-docs/tree/8231f46e1c93179e6e0ea0a02c1e295929f16c0f/src/content/docs/distribute/Sign). Tauri v2 documentation, GitHub snapshot 2026-12-15. **Moderate** for supported formats and mandatory updater signatures, **weak** for future WebView installer size. No OS install was tested.
8. **Electron Forge and RPM contributors.** [Forge RPM maker](https://github.com/electron/forge/blob/fd095203fe9a144ca62a6e14e6e9820bf2636c5f/packages/maker/rpm/src/MakerRpm.ts), 2026-12-15, and [rpmsign](https://github.com/rpm-software-management/rpm/blob/b87011b8945fa7a323a48a3717598b1b28595357/docs/man/rpmsign.1.scd) and [rpmkeys](https://github.com/rpm-software-management/rpm/blob/b87011b8945fa7a323a48a3717598b1b28595357/docs/man/rpmkeys.8.scd) manuals, 2026-12-02, GitHub. **Moderate.** Source and tooling references support building, signing and verifying an RPM. This route alone cannot cover all Linux distributions.
9. **NW.js contributors.** [Getting Started](https://github.com/nwjs/nw.js/blob/1437c7647b26771ffcf962dc3c8242fa18dafca1/docs/For%20Users/Getting%20Started.md#L8), [Manifest Format](https://github.com/nwjs/nw.js/blob/1437c7647b26771ffcf962dc3c8242fa18dafca1/docs/References/Manifest%20Format.md#L47-L53) and [Package and Distribute](https://github.com/nwjs/nw.js/blob/1437c7647b26771ffcf962dc3c8242fa18dafca1/docs/For%20Users/Package%20and%20Distribute.md#L39-L57), GitHub snapshot 2026-12-15. **Moderate for the documented integration model, weak for application fit.** The guides describe browser access to Node, the option to disable it and runtime distribution. No Vanilla build was tested with this host.
