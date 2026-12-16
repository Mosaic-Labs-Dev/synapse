import { html, raw } from "hono/html";
import { inlineTokenCss, studyAssets } from "@synapse/ui/inline";

/** Local self-check. Only the two packaged stylesheets enter the page as raw text. */
export function studyPage() {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Study · Vanilla</title>
        <style>
          body {
            margin: 0;
          }
          output {
            overflow-wrap: anywhere;
          }
          output:empty {
            display: none;
          }
        </style>
        <style>
          ${raw(inlineTokenCss())}
        </style>
        <style>
          ${raw(studyAssets().css)}
        </style>
      </head>
      <body>
        <main data-study>
          <div class="study-sheet">
            <p class="study-prompt" id="prompt">
              How many distinct values can three bits represent?
            </p>
            <div class="study-entry">
              <textarea
                aria-labelledby="prompt"
                inputmode="numeric"
                rows="1"
                enterkeyhint="next"
              ></textarea>
            </div>
            <p class="study-answer" tabindex="-1" hidden>
              Each bit has two possible values. Three bits give 2 × 2 × 2 = 8 combinations.
            </p>
            <button type="button" class="study-next">Next</button>
            <output id="receipt"></output>
          </div>
        </main>
        ${client}
      </body>
    </html>`;
}

const client = html`<script type="module">
  import { mountStudyMenu } from "/design/study.mjs";

  const main = document.querySelector("[data-study]");
  const entry = main.querySelector(".study-entry");
  const input = entry.querySelector("textarea");
  const solution = main.querySelector(".study-answer");
  const receipt = main.querySelector("#receipt");

  // This text specimen has no soundtrack. Sound is a page-only preference for native media.
  let soundOn = false;
  main.addEventListener(
    "play",
    (event) => {
      if (event.target instanceof HTMLMediaElement) event.target.muted = !soundOn;
    },
    true,
  );
  mountStudyMenu(main, {
    productName: "Vanilla",
    soundOn,
    onSoundChange(enabled) {
      soundOn = enabled;
      for (const media of main.querySelectorAll("audio, video")) media.muted = !enabled;
    },
    onFeedback(text) {
      receipt.textContent = "Feedback on this page only — " + text;
    },
  });

  function advance() {
    entry.hidden = !entry.hidden;
    solution.hidden = !entry.hidden;
    if (solution.hidden) input.focus();
    else solution.focus();
  }

  main.querySelector(".study-next").addEventListener("click", advance);
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    advance();
  });
</script>`;
