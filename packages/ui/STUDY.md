# Learner screens

The shared UI owns the paper frame, welcome artwork slot, menu, answer area and navigation styles. Each adapter supplies the content and handles feedback. Keep the controls outside the question region so a screen change can preserve focus and sound preferences. The presentation layer does not select questions, submit course material or score answers.

[ADR-0064](../../docs/decisions/0064-share-everything-thin-platform-adapters.md) places shared screens here. [ADR-0068](../../docs/decisions/0068-local-and-self-hosted-only-for-now.md) keeps the assets local.

## Mount once per learner view

Load the local theme first, then the exported `study.css`. The web adapter's [study page](../web/src/study-page.ts) uses `inlineTokenCss()` and `studyAssets()` and serves the packaged module from the same origin. A host with a bundler can import `mountStudyMenu` from the UI package's `./study.mjs` export. No framework or network request is required by the controller.

```html
<main data-study>
  <section class="study-welcome">
    <span class="study-mark" aria-label="Vanilla" role="img">Vanilla</span>
    <h1>Hi.</h1>
  </section>
  <section class="study-sheet" hidden></section>
</main>
```

```js
import { mountStudyMenu } from "/design/study.mjs";

const root = document.querySelector("[data-study]");
const sheet = root.querySelector(".study-sheet");
const menu = mountStudyMenu(root, {
  productName: "Vanilla",
  welcome: true,
  onFeedback: (text) => showLocalNote(sheet, text),
  onSoundChange: (enabled) => player.setEnabled(enabled),
});

function enterStudy() {
  root.querySelector(".study-welcome").hidden = true;
  sheet.hidden = false;
  menu.setWelcome(false);
}
```

Here the host supplies `showLocalNote` and `player`. Render learner text with `textContent`. Leave out a handler to hide the corresponding control. Give the trigger at least one action. Pass `soundOn` to initialise the switch. Reflect actual playback with `menu.setSound(false)` if playback is denied. Starting audio may require a gesture. There is no bundled soundtrack or recording permission.

Use local transparent art approved for the host. Pass `artwork: { symbol, wordmark }` with same-origin or embedded image URLs. The wordmark is optional. Leave the product name as plain text in the welcome mark. Only the controller enables `data-artwork` after decoding both requested layers. If either fails, `await menu.artworkReady` returns false and the text stays visible. The host supplies the name under [#133](https://github.com/Mosaic-Labs-Dev/vanilla/issues/133). An unnamed trigger says Settings. Distribution of separate logo files remains under [#515](https://github.com/Mosaic-Labs-Dev/vanilla/issues/515).

## Moving between screens

Replace the contents of the sheet, keeping the menu mounted. Keep the fixed controls outside transformed or clipped ancestors. Use a labelled text area in `.study-entry`, native radio inputs inside `.study-option` labels and a real button for `.study-next`. Place necessary diagrams and videos in `.study-figure` with equivalent text. Wide maths or source code can scroll inside `.study-maths` and `.study-code`. Use `.study-file` for filenames and limit `.study-drawing` to the ink surface so the rest of the page can scroll.

- Close with the mark, Escape, focus outside or a pointer outside. Escape restores focus. A draft survives closing. Enter applies feedback, Shift+Enter inserts a line, and composition stays with the input method.
- For different prompts call `menu.close()` before switching context. Supply `getDraft()` and `onDraft(text)` keyed by the current prompt. Submission clears that draft. Keep answer state separate. A request to repeat a question is never a score.
- `decorateInput(field)` can attach a dictation control. Dispatch an input event after editing the field. Use `onClose` to stop listening. The host owns permission, disclosure, disposal and any audio, photo or model processing. Keep typing available. See [the capture study](https://github.com/Mosaic-Labs-Dev/vanilla/issues/379).
- Call `menu.destroy()` on unmount to remove the controls and document listeners. To withdraw the specimen remove the two development routes and their imports, then remove the unused exports. No learner records or settings need migration.

The proposed layout and contrast rules are recorded in [A30–A32](../../docs/parameters.md#a30). Only the paper frame uses translucent ink. Use muted ink or stronger for boundaries that identify an answer field or control.

## Layout details

[Register A31](../../docs/parameters.md#a31) groups the following proposed dimensions. The owner specified the arrangement in [#612](https://github.com/Mosaic-Labs-Dev/vanilla/issues/612). The exact numbers below are unverified design choices for the specimen.

- Welcome mark width is the least of 32vw, 42svh and 21rem. Its fallback is 2–6rem at 7vw. The greeting uses the least of 23vw, 35svh and 17rem at single spacing. The gap is 2–11rem at 10vw. Fit the symbol above the name on a transparent canvas.
- Keep the trigger 3.25–4.5rem wide at 5vw, 3.5–4.75rem high at 5.3vw with 0.35rem padding. Allow 0.5rem beside or below it. The sound switch uses 0.4rem by 0.75rem padding and a 0.6rem gap. Both use 1rem text. Sound line height is 1.25.
- Use 0.3rem vertical, 1rem left and 0.42rem right padding for the composer, radius 1.55rem. Feedback text is 1.0625rem with line height 1.45, vertical padding 0.45rem and right padding 0.25rem. Grow from 2.5rem to the lesser of 32svh and 10rem. Give ordinary answers 0.5rem vertical padding.
- The circular send arrow sits 0.125rem above the baseline edge. The two [inline symbols](assets/study.mjs) use a 24-unit square at 1.15rem and 1.6-unit strokes. Next uses 1.08rem type, 0.5rem by 1.5rem padding, 1rem vertical margins plus the bottom frame inset and a 100rem radius to keep the ends round.

## Verification

Run `npm run check`. From the repository root, run `node --conditions=development --import tsx packages/ui/test/study-browser.mjs > /tmp/study.html` and open the resulting offline file. It should show PASS. Check the local web adapter at `/design/study` with a narrow screen, a keyboard and both colour schemes. Enter an answer, open the mark, type a long note, toggle sound, dismiss, reopen and submit. Check the answer survives, the note is literal text and the switch stays at the upper right. The specimen is an ungraded self-check. Its sound preference applies to native media on that page and the note stays on the page. The first-run flow and model feedback still require a host.
