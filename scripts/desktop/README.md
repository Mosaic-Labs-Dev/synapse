# Vanilla desktop trial

This optional download opens Vanilla in a separate application window. Use a trusted computer and a fresh copy of the application ZIP. Leave your course archive separate.

## Windows

1. Install [Node.js](https://nodejs.org/) 24 or newer with npm. If `node --version` already prints v25.9.0, you can use that installation.
2. Choose **Extract All** on the Vanilla ZIP. Open the folder containing `package-lock.json`.
3. Place your private `.env` beside that file. For OpenAI set `OPENAI_API_KEY`. For Anthropic set both `SYNAPSE_LLM_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`. Check that Windows has not added a `.txt` extension. Keep this folder private.
4. Double-click **Vanilla Desktop.cmd**. Choose **Y** to install the locked project packages and separate Electron runtime on first use. npm and GitHub access are required. Keep the console open while the Vanilla window starts and while studying.
5. Enter your optional introduction and drop your own course ZIP, PDFs or text files. [Review how files are processed](../../packages/web/UPLOAD.md). Check the file types and inferred topics. Use the corner logo to guide the tutor. Press Enter to queue a request.
6. Close the Vanilla window to exit. Reopen the same launcher in the same folder to resume. Use **Vanilla Study.cmd** for the [browser route](../../packages/web/COURSE.md) if desktop startup fails. Stop one before starting the other.

The model needs internet access. **OpenAI and Anthropic charge separately for API usage.** A Claude Pro subscription does not supply API credit. Set a limit with the provider before importing a large course. Whole-PDF visual reading is opt-in and requires an OpenAI model with PDF support. Vanilla has no in-app spend cap.

This is a local prototype. It has no signed installer, automatic updater or OS key vault. No administrator rights or PowerShell policy change should be necessary. The Windows launcher has been inspected and has yet to run on a native Windows machine. Desktop permissions are restricted. Use typed answers when local dictation is unavailable. Drawing and selected images remain private working aids. Grade the description only.

## Where data goes

The service reads only the root `.env` for provider, optional `SYNAPSE_MODEL`, key and data paths. Custom API base URLs are unsupported in this trial. Keep API keys out of notes and source control. By default both launchers use `packages/web/.data`, including the course JSON and local SQLite database. A relative `SYNAPSE_DATA_DIR` or `SYNAPSE_DB_PATH` resolves under `packages/web`. Keep the original files to resume. A different subject needs a fresh data directory and database.

Electron runs the shared app in a utility process. A sandboxed window with no Node integration uses an ephemeral browser session and the local service on a dynamic IPv4 loopback port. A per-launch value is sent only with local requests from that session. Other local requests receive HTTP 403. External navigation, downloads, pop-ups and permission requests are denied. Only the application root is allowed for recovery navigation. The application keeps the existing model, upload and grading code. The local boundary does not protect against another program that can read your files or process memory.

## Manual verification

From the repository root with a fresh checkout, use `npm ci --include=dev`, `npm run build`, then `npm --prefix scripts/desktop ci`. Use `npm --prefix scripts/desktop start` for the desktop app. Use `npm --prefix scripts/desktop run smoke` for an isolated check with temporary files and simulated provider responses. The smoke test reads no learner configuration. The runtime may download on first launch. On Linux x64, if optional CUDA downloads from NuGet fail, use `ONNXRUNTIME_NODE_INSTALL=skip npm ci --include=dev` for the bundled CPU runtime in a fresh checkout. This optional download does not apply to Windows. The test checks sandboxing, a direct HTTP rejection, a fresh file upload, a lesson and a marked answer. On Linux the Electron test can use `--ozone-platform=headless --headless`.

Review the [proposed shell](../../docs/decisions/0075-desktop-shell.md), [open decision #207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207) and [scope #654](https://github.com/Mosaic-Labs-Dev/vanilla/issues/654). Electron 45.7.0 matches the earlier [runtime probe](../../docs/research/125-desktop-shell.md). Withdraw the desktop entry by reverting the dedicated desktop commit on a reviewed development branch. Keep the browser launcher, local course, database and private configuration intact.
