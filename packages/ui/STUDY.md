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

Use local transparent art approved for the host. Set `--study-symbol` and optionally `--study-name` to CSS image URLs and only then add `data-artwork` to the root. Both marks share these layers. Otherwise the visible label is Vanilla. Distribution of separate logo files remains under [#515](https://github.com/Mosaic-Labs-Dev/vanilla/issues/515).

## Moving between screens

Replace the contents of the sheet, keeping the menu mounted. Keep the fixed controls outside transformed or clipped ancestors. Use a labelled text area in `.study-entry`, native radio inputs inside `.study-option` labels and a real button for `.study-next`. Place necessary diagrams and videos in `.study-figure` with equivalent text. Wide maths or source code can scroll inside `.study-maths` and `.study-code`. Use `.study-file` for filenames and limit `.study-drawing` to the ink surface so the rest of the page can scroll.

- Close with the mark, Escape, focus outside or a pointer outside. Escape restores focus. A draft survives closing. Enter applies feedback, Shift+Enter inserts a line, and composition stays with the input method.
- For different prompts call `menu.close()` before switching context. Supply `getDraft()` and `onDraft(text)` keyed by the current prompt. Submission clears that draft. Keep answer state separate. A request to repeat a question is never a score.
- `decorateInput(field)` can attach a dictation control. Dispatch an input event after editing the field. Use `onClose` to stop listening. The host owns permission, disclosure, disposal and any audio, photo or model processing. Keep typing available. See [the capture study](https://github.com/Mosaic-Labs-Dev/vanilla/issues/379).
- Call `menu.destroy()` on unmount to remove the controls and document listeners. To withdraw the specimen remove the two development routes and their imports, then remove the unused exports. No learner records or settings need migration.

## Verification

Run `npm run check`. From the repository root, run `node --conditions=development --import tsx packages/ui/test/study-browser.mjs > /tmp/study.html` and open the resulting offline file. It should show PASS. Check the local web adapter at `/design/study` with a narrow screen, a keyboard and both colour schemes. Enter an answer, open the mark, type a long note, toggle sound, dismiss, reopen and submit. Check the answer survives, the note is literal text and the switch stays at the upper right. The specimen is an ungraded self-check. Its sound preference applies to native media on that page and the note stays on the page. The first-run flow and model feedback still require a host.
