// Starts the web app: npm run dev:web, then open http://localhost:3000.

import { serve } from "@hono/node-server";
import { llmFromEnv } from "./llm-provider.js";
import { createLocalApp } from "./local-app.js";

const { provider, llm, missingKey } = llmFromEnv();
if (!llm) {
  console.warn(`${missingKey} is not set: running without LLM features. See .env.example.`);
} else {
  console.log(`LLM provider: ${provider}`);
}

const app = await createLocalApp({ llm });

const port = Number(process.env.WEB_PORT ?? 3000);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Vanilla web app on http://localhost:${port}`);
});
