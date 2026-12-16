// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { serve } from "@hono/node-server";
import { loadTunables, openStudyStore } from "@synapse/core";
import { createApp } from "./app.js";
import { llmFromEnv } from "./llm-provider.js";

const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.warn(`${missingKey} is not set: running without LLM features. See .env.example.`);
} else {
  console.log(`LLM provider: ${provider}`);
}

const app = createApp({
  store: openStudyStore({
    dataDir: process.env.SYNAPSE_DATA_DIR || ".data",
    dbPath: process.env.SYNAPSE_DB_PATH,
    localStudentId: "dev",
  }),
  tunables: await loadTunables(),
  llm,
});

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port }, () => {
  console.log(`Synapse web app on http://localhost:${port}`);
});
