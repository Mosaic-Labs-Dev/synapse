// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { JsonFileStore, loadTunables, openDatabase } from "@vanilla/core";
import { createApp } from "./app.js";
import { llmFromEnv } from "./llm-provider.js";
import { localUpload } from "./upload.js";

const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.warn(`${missingKey} is not set: running without LLM features. See .env.example.`);
} else {
  console.log(`LLM provider: ${provider}`);
}

if (process.env.VANILLA_DATA_DIR === "") {
  throw new Error("Choose a data directory or unset VANILLA_DATA_DIR.");
}

// Relative paths count from the repository root, so the web app and the MCP
// server share one data folder whichever package directory npm runs them in.
const root = fileURLToPath(new URL("../../../", import.meta.url));
const dir = resolve(root, process.env.VANILLA_DATA_DIR ?? ".data");
let db: ReturnType<typeof openDatabase> | undefined;
const app = createApp({
  practiceDb: () => (db ??= openDatabase(process.env.VANILLA_DB_PATH || join(dir, "vanilla.db"))),
  store: new JsonFileStore(dir),
  tunables: await loadTunables(),
  llm,
  upload: localUpload(dir),
});

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Vanilla web app on http://localhost:${port}`);
});
