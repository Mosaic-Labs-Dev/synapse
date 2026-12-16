// Local development web routes.

import { mountUpload, type Upload } from "./upload.js";
import { Hono } from "hono";
import { loadOrCreate, type LlmClient, type Store, type Tunables } from "@synapse/core";
import { studyAssets } from "@synapse/ui/inline";
import { studyPage } from "./study-page.js";
import { designPage } from "./design-page.js";
import { statusPage } from "./status-page.js";

export interface Deps {
  store: Store;
  tunables: Tunables;
  /** Null when no API key is configured; the app still runs, without LLM features. */
  llm: LlmClient | null;
  upload?: Upload;
}

export function createApp({ store, tunables, llm, upload }: Deps): Hono {
  const app = new Hono();
  const health = { ok: true, llmConfigured: llm !== null };

  app.get("/design", (c) => c.html(designPage()));
  app.get("/design/study", (c) => c.html(studyPage()));
  app.get("/design/study.mjs", (c) =>
    c.body(studyAssets().module, { headers: { "Content-Type": "text/javascript; charset=utf-8" } }),
  );

  async function studentStatus(id: string) {
    const data = await loadOrCreate(store, id);
    return {
      items: data.map.items.length,
      edges: data.map.edges.length,
      queuedQuestions: data.queue.length,
      tunables: tunables.ids().length,
    };
  }

  app.get("/", async (c) => c.html(statusPage(health, await studentStatus("dev"), !!upload)));
  app.get("/api/health", (c) => c.json(health));
  app.get("/api/students/:id/status", async (c) => c.json(await studentStatus(c.req.param("id"))));

  if (upload) mountUpload(app, upload, llm, tunables);
  return app;
}
