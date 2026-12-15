// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { serve } from "@hono/node-server";
import { JsonFileStore, loadTunables } from "@synapse/core";
import { createApp } from "./app.js";
import { AnthropicLlm } from "./llm-anthropic.js";

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.warn("ANTHROPIC_API_KEY is not set: running without LLM features. See .env.example.");
}

const app = createApp({
  store: new JsonFileStore(process.env.SYNAPSE_DATA_DIR ?? ".data"),
  tunables: await loadTunables(),
  llm: apiKey ? new AnthropicLlm(apiKey, process.env.SYNAPSE_MODEL || undefined) : null,
});

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port }, () => {
  console.log(`Synapse web app on http://localhost:${port}`);
});
