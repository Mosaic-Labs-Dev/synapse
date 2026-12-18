// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { serve } from "@hono/node-server";
import {
  JsonFileStore,
  loadTunables,
  localDatabasePath,
  localDataDirectory,
  openDatabase,
} from "@vanilla/core";
import { createApp } from "./app.js";
import { llmFromEnv } from "./llm-provider.js";
import { localUpload } from "./upload.js";

const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.warn(`${missingKey} is not set: running without LLM features. See .env.example.`);
} else {
  console.log(`LLM provider: ${provider}`);
}

const dir = localDataDirectory();
let db: ReturnType<typeof openDatabase> | undefined;
const app = createApp({
  practiceDb: () => (db ??= openDatabase(localDatabasePath(dir))),
  store: new JsonFileStore(dir),
  tunables: await loadTunables(),
  llm,
  upload: localUpload(dir),
});

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Vanilla web app on http://localhost:${port}`);
});
