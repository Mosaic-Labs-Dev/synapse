// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { serve } from "@hono/node-server";
import { JsonFileStore, loadTunables } from "@synapse/core";
import { createApp } from "./app.js";
import { llmFromEnv } from "./llm-provider.js";
import { localUpload } from "./upload.js";

const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.warn(`${missingKey} is not set: running without LLM features. See .env.example.`);
} else {
  console.log(`LLM provider: ${provider}`);
}

if (process.env.SYNAPSE_DATA_DIR === "") {
  throw new Error("Choose a data directory or unset SYNAPSE_DATA_DIR.");
}

const app = createApp({
  store: new JsonFileStore(process.env.SYNAPSE_DATA_DIR ?? ".data"),
  tunables: await loadTunables(),
  llm,
  upload: localUpload(process.env.SYNAPSE_DATA_DIR || ".data"),
});

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Vanilla web app on http://localhost:${port}`);
});
