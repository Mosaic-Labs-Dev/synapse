import { html } from "hono/html";
import { statusSummary, type StatusCounts } from "@vanilla/ui";
import { pageTheme } from "./page-theme.js";

/** Diagnostics stay separate from the learner view. */
export function statusPage(health: { ok: boolean; llmConfigured: boolean }, status: StatusCounts) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Vanilla</title>
        ${pageTheme()}
        <style>
          body {
            line-height: 1.5;
          }
          h1,
          h2,
          h3 {
            line-height: 1.15;
          }
          h1 {
            font-size: 2.5rem;
            margin: 0;
          }
          pre {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
          }
        </style>
      </head>
      <body>
        <main>
          <h1>Vanilla</h1>
          <p>Development build</p>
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
