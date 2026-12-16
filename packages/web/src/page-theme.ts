import { html, raw } from "hono/html";
import { inlineTokenCss } from "@synapse/ui/inline";

/** Only the packaged stylesheet is inserted as raw text. */
export function pageTheme() {
  return html`<style>
      ${raw(inlineTokenCss())}
    </style>
    <style>
      body {
        margin: 2rem auto;
        padding: 0 1rem;
        max-width: 40rem;
        background: var(--paper) var(--grain);
        color: var(--ink);
        font-family: var(--font-interface);
        overflow-wrap: anywhere;
      }
      pre,
      code {
        font-family: "Latin Modern Mono", monospace;
      }
      input,
      button,
      select,
      textarea {
        font: inherit;
      }
      input::file-selector-button {
        font: inherit;
      }
      h1,
      h2,
      h3 {
        font-family: var(--font-heading);
        font-weight: normal;
      }
    </style>`;
}
