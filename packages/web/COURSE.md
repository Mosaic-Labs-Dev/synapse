# Study a local course

## Use your own course

Install Node.js 24 or newer. On Windows, use **Extract All** on the application ZIP and open the folder inside it. Place a private file named `.env` beside `package.json` with `OPENAI_API_KEY` set to your key. Check that the filename does not end in `.txt`. Stop any running demo. For a separate application window, double-click **[Vanilla Desktop.cmd](../../scripts/desktop/README.md)**. For a local browser, open **Vanilla Study.cmd** and use the printed address. Confirm the first installation with **Y**. Keep the same folder to resume your work. Use a fresh extraction and a new private data directory for another course.

Both options use paid API requests. Claude Pro does not cover them. For Anthropic set `SYNAPSE_LLM_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` instead.

For manual setup, follow the [web setup](../../README.md#run-the-web-app) and [upload guide](UPLOAD.md). Run `npm.cmd run dev:web` in PowerShell or `npm run dev:web` in another shell. Keep any local development credentials private. Live extraction, generation and marking can incur charges. Reopening the page alone makes no model request.

The first visit shows a greeting, an optional introduction and a file drop. Review the disclosure before submitting files. Choose a ZIP with folders, individual PDFs or UTF-8 text. Only enable **Read scans and diagrams** if you want to send each complete PDF to a PDF-capable OpenAI model before sorting. This costs extra. Check the file types, confirm the inferred outline if needed and read any warnings. **Next** opens study. By default a fresh topic starts with teaching and then a question. A miss can trigger a different explanation. The app uses the material you supply and never preloads a course in live study.

- Type or dictate a response. Enter submits, Shift+Enter adds a line. Choose one answer for a multiple-choice question. See [sketches and paper photos](../ui/WORKING.md) for private working.
- Select the corner logo for sound and the next-activity request. Press Enter to queue it. A later request replaces it. Submit a blank field to clear it. The latest request guides the next activity. Earlier requests provide context. It never gives credit, erases history or changes a pending test.
- The model assesses written and dictated answers, including the description of a drawing. Multiple-choice selections are marked against a private key. The question and submitted answer stay visible. A correct answer gets a tick. The system keeps its references private.
- A lesson can be text, a diagram, a short vector animation or a worked example. Continue to a check with **Next**. The first generation after a lesson normally stays on the same item. An explicit request can redirect it.
- A tagged formula or fact can return when its FSRS review is due. See [the proposed policy](../../docs/decisions/0134-guided-activities.md) for limits on timing and marks.

## Try the demo

Use Node.js 24 or newer. On Windows choose **Extract All** on the source ZIP. Open the folder inside and double-click **Vanilla Demo.cmd**. Press **Y** to install on first use. Leave the window open.

For manual setup in a fresh checkout, open PowerShell in the folder containing `package-lock.json`.

```powershell
npm.cmd ci --include=dev
npm.cmd run demo
```

On macOS or Linux use `npm ci` and `npm run demo`. Open the printed address, usually <http://127.0.0.1:3000/>. Keep the terminal open. Stop with Ctrl+C.

The demo opens directly on a rectangle question. Try `12 centimeters squared`. A correct answer gets a tick. A wrong answer gets one short correction. Press **Next** to continue. Try the logo, type “move on to volume” and press Enter. That request guides the next new activity.

The [geometry provider](test/geometry-practice.mjs) uses scripted replies in memory. It needs no API key and makes no paid calls. It understands common answers and sample requests, with a limited vocabulary. Restart the server to begin again.

## Data and recovery

Leave the introduction blank to skip it. Otherwise the course file keeps it for tutoring. After the study disclosure, selection uses the introduction, relevant excerpts, available past-paper style tags, branch progress and up to 15 recent prompts, requests, grades and short corrections. Completed grades continue to count after prompts leave this window. Requests and lessons are stored locally with the next assessment. The submitted answer goes to the marker for written questions. The model receives diagram data if the question has a figure. Keep personal or confidential material out of these fields. On-device dictation is available only in supported browsers. No cloud speech fallback runs. Sound may need a gesture. A deliberate mute lasts in the current tab.

The server keeps the saved map and SQLite records locally. New assessments resume after a restart. An open lesson is temporary. Model calls can succeed even if saving fails. Retry the same answer to recover an existing mark. A changed answer against a completed turn is refused. Reopen after a course change. Use a fresh private data folder to try another course.

## Adapter contract

The controller calls an origin-checked local host. The server verifies the saved course snapshot and explicit consent. Activity responses contain only the visible prompt, optional rendered maths, constrained visual data and choices, plus a question token or a lesson continuation. The evaluate response contains the score and short feedback. Private rubrics, keys, misconceptions, source filenames and page numbers are excluded. Existing comparison API routes remain for compatibility.

The live path requests the [fresh-course policy](../../docs/decisions/0138-fresh-course.md). Only a graded answer counts toward coverage. An untested idea has no score. The renderer handles plots, shapes and connected circuit symbols. It checks drawing geometry. Verify the underlying analysis independently, especially if a diagram came from a scan. Practice uses original questions and cannot promise an exact match to an exam.

## Visual settings

[A33](../../docs/parameters.md#a33) groups these provisional presentation choices. They reproduce the owner's [first-run direction](../../docs/decisions/0132-minimal-first-run.md) and [study layout](../../docs/design/study-screens.md). They have no effect on learning parameters. Exact dimensions and icon paths are in the [stylesheet](../ui/assets/course.css) and [markup](../ui/assets/course.html).

- The 1px decorative frame uses 34% ink. Place it at 2.2vw within 0.75–2.25rem plus safe-area clearance. Wash the grain with 80% paper. Use 6vw side padding within 2–6.5rem, a 40rem reading measure, 1rem gaps and 1.5 line spacing. Text is 1.5vw within 1.125–1.375rem, supporting text 1rem. Reserve the top edge plus 5rem, with the prompt at least 34svh down. Leave the bottom edge plus 3rem.
- Keep the reviewed welcome timings of 2700ms with a fade over the last fifth, or 1550ms static with reduced motion. Limit the logo to the smallest of 36vw, 42svh and 21rem. The greeting uses 23vw, 35svh and 17rem. Separate them by 10vw within 2–11rem. Use grayscale at 1.5 contrast with multiply on light paper, inverted screen blending on dark paper. The checkout serves the existing 408px square reference with a text fallback. Reuse and distribution await [#515](https://github.com/Mosaic-Labs-Dev/vanilla/issues/515). *Still room* is the original 31.5-second synthetic keyboard and pad loop from the design exercise, with no external recording.
- Use opaque muted ink for 1px interactive boundaries and primary ink for focus. The outline offset is 3px. Corner mark width is 5vw within 3.25–4.5rem. Keep a 0.5rem gap to the composer, cap it at 28rem and reserve 14rem for controls. Stack at 40rem. The request field stops growing at 32svh or 10rem. Use 2.75rem minimum height for sound, microphone and Next, 1.15rem icons on a 24-unit grid, a 1.6-unit stroke and a pill for Next. File tiles take 6rem each. The drop prompt uses 5vw within 2–3rem and review columns wrap below 12rem.
- The figure uses an 18 × 9 em drawing area, a 3 em label margin on each side and a maximum width of 24rem. Scale labels from a 16-unit em. Use 1px axes and 1.6px paths. Split the opening animation duration equally over the paths. With reduced motion, show the complete figure immediately. Schematics use the same 3 em grid unit and stroke, compress empty grid lines and allow horizontal scrolling within large diagrams. The animation reveals components in order.

## Verification and withdrawal

Run `npm run check`. On a fresh demo server, open [the browser check](http://127.0.0.1:3000/check) for keyboard, photo, retry and comparison checks. Run it separately from manual study because the demo uses one local learner. Native camera and speech support depend on the device. See [ADR-0134](../../docs/decisions/0134-guided-activities.md) for rollback.

## Browser checks

Start a fresh demo process and visit [the activity check](http://127.0.0.1:3000/check) before answering anything. Open [the upload check](http://127.0.0.1:3000/check-upload) to exercise ZIP selection, the optional introduction, visual consent, simulated local dictation, cancellation, retry and completion against a simulated stream. Both pages should show **PASS**. These checks are available only in the demo.
