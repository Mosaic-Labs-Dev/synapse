import { html } from "hono/html";
import { statusSummary, type StatusCounts } from "@synapse/ui";

/** The development placeholder, before the study screens are mounted. */
export function statusPage(health: { ok: boolean; llmConfigured: boolean }, status: StatusCounts) {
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
