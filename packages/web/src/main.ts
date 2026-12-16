// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { serve } from "@hono/node-server";
import { JsonFileStore, loadTunables } from "@vanilla/core";
import { vanillaEnvironment } from "@vanilla/core/compatibility";
import { createApp } from "./app.js";
import { llmFromEnv } from "./llm-provider.js";
import { localUpload } from "./upload.js";

const env = vanillaEnvironment(process.env);
const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.warn(`${missingKey} is not set: running without LLM features. See .env.example.`);
} else {
  console.log(`LLM provider: ${provider}`);
}

const dataDir = env.VANILLA_DATA_DIR ?? ".data";
if (dataDir === "") {
  throw new Error("Choose a data directory or unset VANILLA_DATA_DIR.");
}

const app = createApp({
  store: new JsonFileStore(dataDir),
  tunables: await loadTunables(),
  llm,
  upload: localUpload(dataDir),
});

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Vanilla web app on http://localhost:${port}`);
});
