# Study a local course

## Use your own course

1. Install Node.js 24 or newer with npm. On Windows, use **Extract All** on the application ZIP. Open the folder containing `package.json` and keep your course ZIP separate.
2. Put a private `.env` file beside `package.json`. Check that Windows has not added `.txt`. Set `OPENAI_API_KEY` for OpenAI or both `SYNAPSE_LLM_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` for Anthropic.
3. Stop any running demo. Double-click **[Vanilla Desktop.cmd](../../scripts/desktop/README.md)** for an application window or **Vanilla Study.cmd** for the browser. Confirm first-time installation with **Y** and leave the console open. For browser study, open the printed address.

Both launchers use your provider's API. Reopening the page alone makes no model request. For manual setup, follow the [web setup](../../README.md#run-the-web-app) and [upload guide](UPLOAD.md).

On first use, click the greeting or press Enter or Space to continue. Type an optional introduction and choose a ZIP, PDFs or UTF-8 text files. Check your selection before pressing **Next** to share it. Select the scans and diagrams checkbox only if you want to send complete PDFs to a PDF-capable OpenAI model.

Vanilla sorts [your material](UPLOAD.md) in the background. While the graph is being built, you can try a tutor request or mute the music. A short overview comes from the files. A clean import starts your first lesson automatically. If something is missing, expand **Upload details**. On a pause, use **Retry** without reselecting files or **Change files** to revise the selection.

## Study controls

- **Continue.** Choose **Next**, or press Enter while a lesson or result has focus. A lesson can include a diagram, a short animation or a worked example. The next question usually checks that idea.
- **Answer.** Type or dictate a response, or select one option. Enter submits and Shift+Enter adds a line in a text box. The model marks written answers, including descriptions of drawings. [Sketches and paper photos](../ui/WORKING.md) stay private. Multiple-choice answers use a stored key. A tick means full credit. Partial and incorrect answers can include a correction.
- **Guide the tutor.** Open the corner logo to control sound or ask for a different example, explanation or topic. Press Enter to queue the request. A later request replaces it. Submit a blank field to clear it. The request guides the next new activity and leaves any unanswered question and existing marks intact.

## How Vanilla chooses practice

The tutor normally introduces an unfamiliar idea before testing it. After a miss, it can explain the idea again. Repeated misses can lead to another topic. For new work, Vanilla favors ideas whose prerequisites you have answered correctly, areas without a recent full mark and less practiced or weaker areas. An idea that has waited a long time can move ahead. Only graded answers count toward coverage.

After a full mark on ordinary practice, a fact, constant or formula can get a separate recall card if the original text supports learning it by heart. The current checks recognize English cues and can miss or misread them. A scheduled review repeats the stored prompt. Partial credit defers the recall rating. Existing cards remain available. Neither a full mark nor a lesson proves unaided recall. The [study order and review policy](../../docs/decisions/0139-guided-continuity.md) are experimental.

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

**Resume.** Reopen the same course and choose **Next** to resume a saved lesson or unanswered question. Its prompt comes from local storage. Marks persist across restarts. Unsubmitted drafts, working images and requests still waiting in the text box or queue stay in the current page.

**Storage.** New Windows desktop courses normally use `%APPDATA%\Vanilla\study`. Browser study and older desktop builds use `packages/web/.data`. With no override, desktop resumes a course there if it is the only one. An existing `SYNAPSE_DATA_DIR=.data` still selects `packages/web/.data`. If both folders have records, set `SYNAPSE_DATA_DIR` to the full path you want. Keep the course file `dev.json` and its matching SQLite database together. For another subject, select a fresh private data folder and leave `SYNAPSE_DB_PATH` unset.

**Transfer.** Stop both launchers before [making an offline backup](../../scripts/desktop/README.md#make-an-offline-backup) with **Vanilla Backup.cmd**. Check both source paths. To [restore](../../scripts/desktop/README.md#replacing-the-app-or-using-both-launchers), set `SYNAPSE_DATA_DIR` to the full backup folder path in your new `.env` and remove `SYNAPSE_DB_PATH`. This folder becomes the active course. Keep a separate copy until you confirm your progress. Use only one launcher at a time.

**Troubleshooting.** If generation or marking fails, follow the on-screen hint. Check free disk space, provider access or quota as indicated. Restart after changing `.env`. Retry the same answer to recover a saved mark. The server refuses a different answer to an already marked question. If the course changed, choose **Reopen course**. A provider request can succeed even when a local save fails.

**Model context.** The course file keeps your optional introduction. The tutor can receive it with relevant passages, past-paper style tags, progress estimates, your current request and relevant entries from the [last 15 activities](../../docs/research/655-study-context.md). These can include prompts, earlier requests, grades and short corrections. Older grades still inform progress. For marking, the model receives the submitted written answer and any question diagram. Keep confidential material out of these fields. Dictation uses on-device support where available. Sound may need a gesture. A deliberate mute lasts in the current tab.

## Adapter contract

The controller calls an origin-checked local host. The server verifies the saved course snapshot and explicit consent. Activity responses contain only the visible prompt, optional rendered maths, constrained visual data and choices, plus a question token or a lesson continuation. The evaluate response contains the score and short feedback. Private rubrics, keys, misconceptions, source filenames and page numbers are excluded. Existing comparison API routes remain for compatibility.

The live path requests the [fresh-course policy](../../docs/decisions/0138-fresh-course.md). Only a graded answer counts toward coverage. An untested idea has no score. The renderer handles plots, shapes and connected circuit symbols. It checks drawing geometry. Verify the underlying analysis independently, especially if a diagram came from a scan. Practice uses original questions and cannot promise an exact match to an exam.

## Visual settings

[A33](../../docs/parameters.md#a33) groups these provisional presentation choices. They reproduce the owner's [first-run direction](../../docs/decisions/0132-minimal-first-run.md) and [study layout](../../docs/design/study-screens.md). They have no effect on learning parameters. Exact dimensions and icon paths are in the [stylesheet](../ui/assets/course.css) and [markup](../ui/assets/course.html).

- The 1px decorative frame uses 34% ink. Place it at 2.2vw within 0.75–2.25rem plus safe-area clearance. Wash the grain with 80% paper. Use 6vw side padding within 2–6.5rem, a 40rem reading measure, 1rem gaps and 1.5 line spacing. Text is 1.5vw within 1.125–1.375rem, supporting text 1rem. Reserve the top edge plus 5rem, with the prompt at least 34svh down. Leave the bottom edge plus 3rem.
- Keep the reviewed welcome timings of 2700ms with a fade over the last fifth, or 1550ms static with reduced motion. Limit the logo to the smallest of 36vw, 42svh and 21rem. The greeting uses 23vw, 35svh and 17rem. Separate them by 10vw within 2–11rem. Use grayscale at 1.5 contrast with multiply on light paper, inverted screen blending on dark paper. The checkout serves the existing 408px square reference with a text fallback. Reuse and distribution await [#515](https://github.com/Mosaic-Labs-Dev/vanilla/issues/515). *Still room* is the original 31.5-second synthetic keyboard and pad loop from the design exercise, with no external recording.
- Use opaque muted ink for 1px interactive boundaries and primary ink for focus. The outline offset is 3px. Corner mark width is 5vw within 3.25–4.5rem. Keep a 0.5rem gap to the composer, cap it at 28rem and reserve 14rem for controls. Stack at 40rem. The request field stops growing at 32svh or 10rem. Use 2.75rem minimum height for sound, microphone and Next, 1.15rem icons on a 24-unit grid, a 1.6-unit stroke and a pill for Next. File tiles take 6rem each. The drop prompt uses 5vw within 2–3rem. Show up to three tiles and three preview headings. The expanded file and notice lists scroll within 32svh.
- Use the greeting as the timing unit. Sheets fade over 540ms and controls over 270ms. The spinner turns in 900ms. The request spotlight lasts up to three beats (8100ms), then sound takes two (5400ms). Focus or interaction pauses the timer. Next advances and Escape dismisses. Reduced motion keeps the guide manual. Completion or failure ends it immediately. Use an 80% black backdrop with inactive menu controls at 25% opacity.
- The figure uses an 18 × 9 em drawing area, a 3 em label margin on each side and a maximum width of 24rem. Scale labels from a 16-unit em. Use 1px axes and 1.6px paths. Split the opening animation duration equally over the paths. With reduced motion, show the complete figure immediately. Schematics use the same 3 em grid unit and stroke, compress empty grid lines and allow horizontal scrolling within large diagrams. The animation reveals components in order.

## Verification and withdrawal

Run `npm run check` and the [desktop storage and backup checks](../../scripts/desktop/README.md#manual-verification). Native camera and speech support depend on the device. Follow the [withdrawal plan](../../docs/decisions/0139-guided-continuity.md#alternatives-and-withdrawal) to keep existing lesson and grade records readable.

## Browser checks

Start a fresh demo process and visit [the activity check](http://127.0.0.1:3000/check) before answering anything. Open [the upload check](http://127.0.0.1:3000/check-upload) to exercise ZIP selection, the optional introduction, visual consent, simulated local dictation, cancellation, retry and completion against a simulated stream. Both pages should show **PASS**. These checks are available only in the demo.
