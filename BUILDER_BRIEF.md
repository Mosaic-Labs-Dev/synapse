# Brief: build issue #207

Read issue #207 (`gh issue view 207 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

DECISION (maintainer, 18 Dec, #207): Electron is accepted for the standalone desktop app. Mark ADR-0075 Accepted (Deciders: maintainer, 18 Dec 2026), keep its text otherwise.

Build the first desktop slice as a new workspace package `packages/desktop` (`@vanilla/desktop`), a thin platform adapter per ADR-0064:
1. Electron main process owns the window; the shared core runs in a Node utility process; the renderer is sandboxed (contextIsolation, no nodeIntegration) and talks to the host through a small validated IPC surface. The renderer shows the existing shared screens (reuse `packages/ui` and what `packages/web` already serves; do not copy logic).
2. #186 keychain: store the student's API key only in a verified OS credential store (Electron `safeStorage` only where the backend is a real OS store; refuse the Linux basic-text fallback) or a well-maintained keychain library; if unavailable, do not save and report it. Key never logged, never sent to the renderer after save, never in SQLite or files in plain text. Tests with a fake store.
3. Update on open: on launch check GitHub Releases for a newer version. Windows/macOS: Electron autoUpdater flow (download, offer restart). Linux: show "a new version is out" with the release link. Off when no network; never blocks opening. Release publishing itself can be a documented TODO.
4. `npm run dev:desktop` script; keep CI green without needing a display (unit-test the main/IPC logic; skip launching Electron in CI if it cannot run headless, and say so).
Do not build the settings screen, model loop or installers yet (next issues: #126, #127, #128). No invented values: anything like update-check frequency or timeouts is TBD in tunables with a parameters row.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
