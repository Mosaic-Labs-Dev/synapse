import { uploadPanel } from "./upload-panel.js";
import { html } from "hono/html";
import { statusSummary, type StatusCounts } from "@synapse/ui";

/** The development placeholder, before the study screens are mounted. */
export function statusPage(
  health: { ok: boolean; llmConfigured: boolean },
  status: StatusCounts,
  upload = false,
) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Synapse</title>
        <style>
          body {
            font-family: system-ui, sans-serif;
            max-width: 40rem;
            margin: 2rem auto;
            padding: 0 1rem;
            background: #faf9f5;
            color: #20201f;
            line-height: 1.5;
          }
          h1,
          h2,
          h3 {
            font-family: Georgia, serif;
            line-height: 1.15;
          }
          h1 {
            font-size: 2.5rem;
            margin: 0;
          }
          section {
            border: 1px solid;
            padding: 1rem;
            margin: 2rem 0;
            box-shadow: 3px 3px 0 #222;
          }
          section h2 {
            margin-top: 0;
            font-size: 1.7rem;
          }
          fieldset {
            min-width: 0;
            margin: 0 0 1rem;
            border: 1px dashed #888;
          }
          legend {
            font-weight: bold;
            overflow-wrap: anywhere;
            max-width: 100%;
          }
          label:not([hidden]) {
            display: grid;
            gap: 0.3rem;
            margin: 0.5rem 0;
            min-width: 0;
          }
          input,
          button,
          select {
            font: inherit;
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
          }
          input,
          select {
            padding: 0.45rem;
            background: white;
            color: inherit;
            border: 1px solid #888;
          }
          input[type="file"] {
            font-size: 0.875rem;
          }
          button {
            background: #20201f;
            color: white;
            border: 1px solid #20201f;
            padding: 0.65rem 0.8rem;
            margin: 0.4rem 0;
            cursor: pointer;
          }
          button:disabled {
            background: #595959;
            cursor: wait;
          }
          #cancel {
            background: transparent;
            color: inherit;
          }
          #rows,
          #notices,
          #progress {
            overflow-wrap: anywhere;
          }
          #notices:empty,
          #progress:empty {
            margin: 0;
          }
          #refresh {
            color: inherit;
          }
          pre {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
          }
        </style>
      </head>
      <body>
        <main>
          <h1>Synapse</h1>
          <p>Development build</p>
          ${upload && !status.items ? uploadPanel(health.llmConfigured) : ""}
          <h2>Server status</h2>
          <p>${statusSummary(status)}</p>
          <p>
            ${health.llmConfigured ? "Language model configured." : "No language model configured."}
          </p>
          <details>
            <summary>Raw diagnostics</summary>
            <pre id="status">${JSON.stringify({ health, status }, null, 2)}</pre>
          </details>
        </main>
      </body>
    </html>`;
}
