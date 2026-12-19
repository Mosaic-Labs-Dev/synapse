// Local development web routes.
import type { DatabaseSync } from "node:sqlite";
import { mountPractice } from "./practice.js";
import { coursePage, mountCourseAssets } from "./course-page.js";
import { mountFirstOpen } from "./first-open.js";
import { mountCourseReview, mountProgress } from "./course.js";

import { mountUpload, type Upload } from "./upload.js";
import { Hono } from "hono";
import { loadOrCreate, type LlmClient, type Store, type Tunables } from "@vanilla/core";
import { studyAssets } from "@vanilla/ui/inline";
import { studyPage } from "./study-page.js";
import { designPage } from "./design-page.js";
import { statusPage } from "./status-page.js";

export interface Deps {
  store: Store;
  tunables: Tunables;
  /** Null when no API key is configured; the app still runs, without LLM features. */
  llm: LlmClient | null;
  upload?: Upload;
  /** Shared local connection for progress and marked practice. */
  practiceDb?: () => DatabaseSync;
}

export function createApp({ store, tunables, llm, upload, practiceDb }: Deps): Hono {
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

  app.get("/status", async (c) => {
    c.header("Cache-Control", "no-store");
    try {
      return c.html(statusPage(health, await studentStatus("dev")));
    } catch {
      return c.text("Cannot read the saved course. Check local storage before retrying.", 500);
    }
  });
  app.get("/", async (c) => {
    c.header("Cache-Control", "no-store");
    c.header("Content-Security-Policy", "frame-ancestors 'none'");
    try {
      const current = await store.load("dev");
      if (!current && !upload) return c.html(statusPage(health, await studentStatus("dev")));
      if (current && current.learner.studentId !== "dev")
        return c.html(coursePage("unavailable"), 409);
      return c.html(
        coursePage(
          current ? "saved" : llm ? "new" : "offline",
          Boolean(llm && practiceDb),
          Boolean(practiceDb),
        ),
      );
    } catch {
      return c.html(coursePage("unavailable"), 500);
    }
  });
  mountCourseAssets(app);
  app.get("/api/health", (c) => c.json(health));
  app.get("/api/students/:id/status", async (c) => c.json(await studentStatus(c.req.param("id"))));

  mountCourseReview(app, store);
  if (practiceDb) mountProgress(app, store, tunables, practiceDb);
  if (practiceDb) mountFirstOpen(app, store, practiceDb);
  if (llm && practiceDb) mountPractice(app, store, llm, tunables, practiceDb);
  if (upload) mountUpload(app, upload, llm, tunables);
  return app;
}
