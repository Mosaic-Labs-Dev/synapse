// The web app's routes. A stub for now: the real screens (upload, questions
// with answer timing, feedback) are roadmap task 13.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { loadOrCreate, type LlmClient, type Store, type Tunables } from "@synapse/core";

export interface Deps {
  store: Pick<Store, "load">;
  tunables: Tunables;
  /** Null when no API key is configured; the app still runs, without LLM features. */
  llm: LlmClient | null;
}

const INDEX_PATH = fileURLToPath(new URL("../public/index.html", import.meta.url));

export function createApp({ store, tunables, llm }: Deps): Hono {
  const app = new Hono();

  app.get("/", async (c) => c.html(await readFile(INDEX_PATH, "utf8")));

  app.get("/api/health", (c) => c.json({ ok: true, llmConfigured: llm !== null }));

  app.get("/api/students/:id/status", async (c) => {
    const data = await loadOrCreate(store, c.req.param("id"));
    return c.json({
      items: data.map.items.length,
      edges: data.map.edges.length,
      queuedQuestions: data.queue.length,
      tunables: tunables.ids().length,
    });
  });

  return app;
}
