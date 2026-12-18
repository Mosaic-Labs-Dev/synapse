# @vanilla/desktop

The standalone desktop app: an Electron shell around Vanilla's shared core and screens ([ADR-0075](../../docs/decisions/0075-desktop-shell.md)). It is a thin platform adapter ([ADR-0064](../../docs/decisions/0064-share-everything-thin-platform-adapters.md)): the screens and the learning logic are the same ones the web app serves.

This is the first slice. The settings screen (#126), the model loop (#127) and the installers (#128) come next.

## Run it

```bash
npm install
node node_modules/electron/install.js   # once: downloads the Electron binary
npm run dev:desktop
```

`npm install` doesn't run Electron's download script by default under npm 11, so the binary is fetched by hand once. `dev:desktop` builds the workspace (`tsc -b`) and starts Electron on `dist/main.js`. Data goes to the same local folder as the web app (`VANILLA_DATA_DIR` overrides it).

## How it fits together

| Process | File | What it does |
| --- | --- | --- |
| Main | [`src/main.ts`](src/main.ts) | Owns the window, keeps the API key and checks for updates. Answers every `vanilla://app/` request by passing it to the core process. |
| Core (Electron utility process) | [`src/core-host.ts`](src/core-host.ts) | Runs the web app from [`@vanilla/web/local-app`](../web/src/local-app.ts), and through it `@vanilla/core` and the SQLite store. |
| Renderer (sandboxed) | [`src/preload.cts`](src/preload.cts) | Shows the shared pages. No Node, `contextIsolation` on. `window.vanilla.key` and `window.vanilla.settings` are its only way to reach the host. |

- **No network port.** Pages are served over the private `vanilla://` scheme through [`src/bridge.ts`](src/bridge.ts), so nothing listens on localhost. Bodies travel whole: a streamed response (such as upload progress) arrives when it is complete.
- **Locked-down window.** Navigation away from `vanilla://app/` is blocked, new windows are refused and `https` links open in the system browser ([`src/navigation.ts`](src/navigation.ts)). Permission requests (camera, notifications and so on) are denied. `<webview>` is refused.
- **Validated IPC.** Six channels ([`src/ipc.ts`](src/ipc.ts)): `key-status`, `key-save`, `key-remove`, `settings-get`, `settings-provider` and `settings-model`. Each checks that the request comes from an app page and has the right number of arguments. A test keeps the preload's channels and the host's in step.

## Settings: provider and model (#126)

The settings screen ([`@vanilla/ui`](../ui/src/settings-screen.ts)) lets the student choose a provider and a model. The host builds the dropdown with the shared core logic (`modelChoices`, [ADR-0158](../../docs/decisions/0158-default-model-and-quality-gated-list.md)): the shipped evaluated list intersected with the provider's live list for the saved key, plus the default. The evaluated list is empty until a model passes the quality bar, so for now the dropdown shows only the default. `settings-model` saves only a model the dropdown offers. The choice is kept in `model-settings.json` (provider and model IDs only; no key). The key is read in the main process and sent only to the provider's list-models endpoint.

## The API key (#186)

[`src/key-store.ts`](src/key-store.ts) saves the key only when an OS credential store protects it:

- It is encrypted with Electron's `safeStorage`, whose encryption key is held by macOS Keychain, Windows DPAPI or, on Linux, GNOME libsecret or KWallet. Only the encrypted bytes are written, to `api-key.bin` in the app's data folder (owner-only, written atomically).
- On Linux, `safeStorage` falls back to a hardcoded password (`basic_text`) when no secret service is running. That backend, an unknown one, or no encryption at all means **the key is not saved** and the student is told why.
- Before writing, the store checks that the encrypted bytes don't contain the key and decrypt back to it.
- The key is never logged, never in an error message, never in SQLite, and never sent back to the renderer: `key-status` only says whether one is saved. `KeyStore.read()` is for the main process's own model calls (#127).

Open questions:

- The check uses `safeStorage`'s synchronous API because its `getSelectedStorageBackend()` names the Linux backend. Electron 45 logs that `isEncryptionAvailable` is deprecated in favour of the asynchronous API, which doesn't say which provider it used ([#374](https://github.com/Mosaic-Labs-Dev/vanilla/issues/374)). Moving to the asynchronous API waits on that.
- The OS checks in #186 (save and read back after a restart on each system, no plain-text copy) still need a person on each platform.

## Update on open

On launch, once the window is up, [`src/update-check.ts`](src/update-check.ts) asks GitHub Releases (`/repos/Mosaic-Labs-Dev/vanilla/releases/latest`) whether a newer version is out:

- **Offline:** skipped. **No release, already current, or any error:** nothing shown. Opening the app never waits for the check.
- **Windows and macOS, packaged:** Electron's `autoUpdater` downloads the release and offers a restart. If the download fails, it falls back to the Linux behaviour.
- **Linux, or a development build:** a message says a new version is out, with a button that opens its release page.

The check's time limit is [C110](../../docs/parameters.md#c110), TBD ([#814](https://github.com/Mosaic-Labs-Dev/vanilla/issues/814)); while it is unset the check has no limit of its own. Which mechanism to keep, and how updates are signed, is [#187](https://github.com/Mosaic-Labs-Dev/vanilla/issues/187) and [#373](https://github.com/Mosaic-Labs-Dev/vanilla/issues/373).

**TODO: publishing releases.** Nothing builds or publishes releases yet (#128). For the update flow to work, each GitHub release needs a semver tag (such as `v0.2.0`) and:

- Windows: the Squirrel.Windows `RELEASES` file and `.nupkg` packages, read from `releases/download/<tag>/`.
- macOS: a signed app zip and `darwin-<arch>-update.json` in Squirrel.Mac's [static JSON format](https://github.com/Squirrel/Squirrel.Mac#update-file-json-format) pointing at it. Squirrel.Mac only installs signed apps.

## Tests and CI

The tests (`test/`) cover the main-process logic with fakes: the key store, IPC checks, navigation rules, the request bridge (including the real web app behind it) and the update flow. They don't start Electron, so CI needs neither a display nor the Electron binary. Starting the app itself is a manual check: `npm run dev:desktop`, or under `xvfb-run` on a Linux machine without a display.
