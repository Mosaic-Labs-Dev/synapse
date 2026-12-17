import type { DatabaseSync } from "node:sqlite";
import {
  openPractice,
  PracticeConflict,
  type LlmClient,
  type Store,
  type Tunables,
} from "@vanilla/core";
import { courseParts } from "@vanilla/ui/course";
import { lessonHtml } from "@vanilla/ui";
import type { Hono } from "hono";

// Mounted after the shared course origin, JSON and no-cache checks. This
// adapter has one local learner. Don't start a second paid call on double tap.
export function mountPractice(
  app: Hono,
  store: Store,
  llm: LlmClient,
  tunables: Tunables,
  database: () => DatabaseSync,
) {
  let busy = false;
  const shares = async () => (await store.paperShares?.("dev")) ?? [];
  async function load() {
    const data = await store.load("dev");
    return data?.learner.studentId === "dev" ? data : null;
  }
  for (const action of ["practice", "mark"] as const) {
    app.post("/api/course/" + action, async (c) => {
      const input: unknown = await c.req.json().catch(() => null);
      const invalid = () => c.text("Invalid practice request.", 400);
      if (!input || typeof input !== "object" || Array.isArray(input)) return invalid();
      const { consent, token, answer, responseTimeMs } = input as Record<string, unknown>;
      if (consent !== true || Object.keys(input).length !== (action === "practice" ? 1 : 4))
        return invalid();
      const snapshot = c.req.header("X-Vanilla-Course");
      if (!snapshot) return invalid();
      if (busy) return c.text("Practice in progress. Try again.", 503);
      busy = true;
      try {
        if (action === "practice") {
          const practice = await openPractice(database(), llm, tunables, load, snapshot, shares);
          const q = await practice.next();
          if ("done" in q) return c.json(q);
          // A first turn shows its passage on the shared lesson screen, above the question.
          const lesson = q.lesson
            ? lessonHtml({
                kind: "text",
                topic: `New topic: ${q.lesson.topic}`,
                text: q.lesson.quote,
                source: { fileName: q.lesson.fileName, pages: q.lesson.pages },
              })
            : undefined;
          return c.json({ token: q.token, prompt: q.prompt, parts: courseParts(q.prompt), lesson });
        }
        if (
          typeof token !== "string" ||
          !token.trim() ||
          typeof answer !== "string" ||
          !answer.trim() ||
          typeof responseTimeMs !== "number" ||
          !Number.isFinite(responseTimeMs) ||
          responseTimeMs < 0
        )
          return invalid();
        const practice = await openPractice(database(), llm, tunables, load, snapshot, shares);
        const result = await practice.submit(token, answer, responseTimeMs);
        return c.json({
          ...result,
          parts: courseParts(result.feedback),
          quoteParts: courseParts(result.quote),
        });
      } catch (error) {
        if (error instanceof PracticeConflict) return c.text("Course or answer changed.", 409);
        return c.text("Could not complete practice. Try again.", 503);
      } finally {
        busy = false;
      }
    });
  }
}
