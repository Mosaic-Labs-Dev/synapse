# Vanilla desktop trial

This optional download opens Vanilla in a separate application window. Use a trusted computer and a fresh copy of the application ZIP. Leave your course archive separate.

## Windows

1. Install [Node.js](https://nodejs.org/) 24 or newer with npm. If `node --version` already prints v25.9.0, you can use that installation.
2. Choose **Extract All** on the Vanilla ZIP. Open the folder containing `package-lock.json`.
3. Place your private `.env` beside that file. For OpenAI set `OPENAI_API_KEY`. For Anthropic set both `SYNAPSE_LLM_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`. Check that Windows has not added a `.txt` extension. Keep this folder private.
4. Double-click **Vanilla Desktop.cmd**. Choose **Y** to install the locked project packages and separate Electron runtime on first use. npm and GitHub access are required. Keep the console open while the Vanilla window starts and while studying.
5. On first use, enter your optional introduction and drop your own course ZIP, PDFs or text files. [Review how files are processed](../../packages/web/UPLOAD.md). Choose **Next** to share the material with your provider. Sorting and topic grouping happen automatically. Use the corner logo to guide the tutor. Press Enter to queue a request.
6. Close the Vanilla window to exit. Reopen the launcher to resume. [Check the data folder](#where-data-goes) before replacing the application or switching to the [browser launcher](../../packages/web/COURSE.md). Stop one before starting the other.

The model needs internet access. Whole-PDF visual reading is opt-in and requires an OpenAI model with PDF support.

This is a local prototype. It has no signed installer, automatic updater or OS key vault. No administrator rights or PowerShell policy change should be necessary. The Windows launcher has been inspected and has yet to run on a native Windows machine. Desktop permissions are restricted. Use typed answers when local dictation is unavailable. Drawing and selected images remain private working aids. Grade the description only.

## Where data goes

The service reads only the root `.env` for provider, optional `SYNAPSE_MODEL`, key and data paths. Custom API base URLs are unsupported in this trial. Keep API keys out of notes and source control.

- New desktop courses use the `study` folder under [Electron's per-user data path](https://www.electronjs.org/docs/latest/api/app#appgetpathname). On Windows, paste `%APPDATA%\Vanilla\study` into File Explorer. On macOS look under `~/Library/Application Support/Vanilla/study`. On Linux the usual location is `~/.config/Vanilla/study`. Use a private local path if your system syncs or shares this folder.
- The browser and earlier desktop builds use `packages/web/.data`. With no overrides, desktop resumes there and shows a notice if only that folder has records. If both locations contain records, startup stops. Choose one with `SYNAPSE_DATA_DIR`. The app never copies or merges the two histories.
- Any explicit data folder, including `SYNAPSE_DATA_DIR=.data` from the old template, takes priority. Remove the setting entirely to use automatic selection. Keep `SYNAPSE_DB_PATH` unset or blank to use `synapse.db` beside `dev.json`. Setting just the database path keeps the course in `packages/web/.data`. Both relative settings resolve from `packages/web`.

## Make an offline backup

1. Close desktop and stop the browser server. In the application folder for your current course, double-click **Vanilla Backup.cmd** or run `node scripts/desktop/backup.mjs` with Node.js 24 or newer. Keep the root `.env` and the extracted application files in place. The tool uses the desktop data paths above and requires no key, npm install, build or internet connection.
2. Check both source paths and the destination shown before pressing **Y** and Enter. Press Enter alone to cancel. Choose a private, local home directory for this account. If it syncs to a cloud drive, cancel and use the manual instructions below.
3. Wait for **Backup saved** and keep the printed folder path. Each run creates a fresh `Vanilla-Backup-…` folder under your home directory (usually `%USERPROFILE%` on Windows). The two files are `dev.json` and `synapse.db`, even with a custom database name. They include private excerpts, the introduction and learner records. The backup excludes the original uploads, other files and `.env`. Keep your originals separately.

The [SQLite online backup](https://nodejs.org/api/sqlite.html#sqlitebackupsourcedb-path-options) includes committed changes in the write-ahead log. A read-only connection can create SQLite `-wal` and `-shm` files beside the source database. Leave those files in place. The utility checks that the course bytes stayed unchanged, checks the outer record format and migration history, and runs SQLite integrity and foreign-key checks on the copy. Open the copy in the app to confirm your course and progress. If interrupted or a check fails, keep the originals and avoid using any unfinished copy.

## Replacing the app or using both launchers

1. For a default desktop course on the same OS account and profile, extract the new application and supply your private `.env` again. If moving a course from another computer or an older application folder, make the backup first. A fresh extraction cannot search your old copies.
2. **To restore a backup**, stop both launchers and place the intact backup folder in a private location. Keep a second copy if you need an untouched archive. Set `SYNAPSE_DATA_DIR` in the new root `.env` to its full path, for example `SYNAPSE_DATA_DIR=C:/Users/Alex/Vanilla-Backup-abcdef`. Remove `SYNAPSE_DB_PATH`, including any previous custom path. Reopen Vanilla. The selected folder becomes your active course. Confirm your course and progress before retiring the originals.
3. To share the same live course with **Vanilla Study.cmd**, set `SYNAPSE_DATA_DIR` to that course's full folder path. Keep a separate database setting only if the matching database still lives elsewhere. Use one launcher at a time. Use a fresh folder and database for a different subject.

**Manual transfer** is also possible when the old application has no backup launcher or the tool cannot verify the files. Stop both apps. Copy the whole original data folder to a new private location outside the application, including any SQLite `-wal`, `-shm` or `-journal` files. For a separately configured database, copy it with its companion files and set its full new `SYNAPSE_DB_PATH`. Point `SYNAPSE_DATA_DIR` at the transferred folder. Avoid links, shared folders and existing destinations. Keep any incomplete or damaged originals for recovery.

## Local access

The desktop app creates its default study folder with owner-only permissions on POSIX systems. Windows inherits the profile's permissions. Check access to any older or custom folder yourself. Avoid synced or shared drives. The files are unencrypted.

Electron runs the shared app in a utility process. A sandboxed window with no Node integration uses an ephemeral browser session and the local service on a dynamic IPv4 loopback port. A per-launch value is sent only with local requests from that session. Other local requests receive HTTP 403. External navigation, downloads, pop-ups and permission requests are denied. Only the application root is allowed for recovery navigation. The application keeps the existing model, upload and grading code. The local boundary does not protect against another program that can read your files or process memory.

## Manual verification

Run `node --test scripts/desktop/test/storage.test.mjs scripts/desktop/test/backup.test.mjs` from the repository root with Node 24. It uses temporary folders to check replacement copies, older courses, explicit paths, conflicts, unsafe files and recovery of a pending lesson from the SQLite write-ahead log.

From a fresh checkout, use `npm ci --include=dev`, `npm run build`, then `npm --prefix scripts/desktop ci`. Use `npm --prefix scripts/desktop start` for the desktop app. Use `npm --prefix scripts/desktop run smoke` for an isolated check with temporary files and simulated provider responses. The smoke test reads no learner configuration. The runtime may download on first launch. On Linux x64, if optional CUDA downloads from NuGet fail, use `ONNXRUNTIME_NODE_INSTALL=skip npm ci --include=dev` for the bundled CPU runtime in a fresh checkout. This optional download does not apply to Windows. The test checks sandboxing, a direct HTTP rejection, a fresh file upload, a lesson, a marked answer and both saved files in a temporary Electron profile. On Linux the Electron test can use `--ozone-platform=headless --headless`.

Review the [proposed shell](../../docs/decisions/0075-desktop-shell.md), [open decision #207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207) and [scope #654](https://github.com/Mosaic-Labs-Dev/vanilla/issues/654). Electron 45.7.0 matches the earlier [runtime probe](../../docs/research/125-desktop-shell.md). Withdraw the desktop entry by reverting the dedicated desktop commit on a reviewed development branch. Keep the browser launcher, local course, database and private configuration intact.
