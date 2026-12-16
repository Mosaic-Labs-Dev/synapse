import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  openPractice,
  PracticeConflict,
  type LlmClient,
  type LessonContext,
  type Store,
  type Tunables,
} from "@synapse/core";
import { courseParts } from "@synapse/ui/course";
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
  let lesson:
    { snapshot: string; context: LessonContext; continuation: string; view: object } | undefined;
  async function load() {
    const data = await store.load("dev");
    return data?.learner.studentId === "dev" ? data : null;
  }
  for (const action of ["practice", "mark", "activity", "evaluate"] as const) {
    app.post("/api/course/" + action, async (c) => {
      const input: unknown = await c.req.json().catch(() => null);
      const invalid = () => c.text("Invalid practice request.", 400);
      if (!input || typeof input !== "object" || Array.isArray(input)) return invalid();
      const { consent, token, answer, responseTimeMs, instruction, continuation, study } =
        input as Record<string, unknown>;
      if (
        consent !== true ||
        Object.keys(input).length !==
          (action === "practice"
            ? 1
            : action === "activity"
              ? 2 + Number(continuation !== undefined) + Number(study === true)
              : 4)
      )
        return invalid();
      const snapshot = c.req.header("X-Vanilla-Course");
      if (!snapshot) return invalid();
      if (busy) return c.text("Practice in progress. Try again.", 503);
      busy = true;
      try {
        if (action === "activity") {
          if (typeof instruction !== "string" || /[\uD800-\uDFFF]/u.test(instruction))
            return invalid();
          const practice = await openPractice(database(), llm, tunables, load, snapshot);
          if (continuation !== undefined && (typeof continuation !== "string" || !continuation))
            return invalid();
          if (lesson?.snapshot !== snapshot) lesson = undefined;
          if (lesson && continuation === undefined)
            return c.json({ ...lesson.view, usedInstruction: false });
          if (lesson && continuation !== lesson.continuation) throw new PracticeConflict();
          const next = await practice.guided(instruction.trim(), lesson?.context, study === true);
          const view = next.view;
          lesson = undefined;
          if ("done" in view) return c.json(view);
          const response = {
            ...view,
            usedInstruction: next.usedInstruction,
            parts: courseParts(view.prompt),
            ...("options" in view && view.options
              ? { optionParts: view.options.map(courseParts) }
              : {}),
          };
          if (next.lesson) {
            const continuation = randomUUID();
            lesson = {
              snapshot,
              context: next.lesson,
              continuation,
              view: { ...response, continuation },
            };
            return c.json({ ...response, continuation });
          }
          return c.json(response);
        }
        if (action === "practice") {
          const practice = await openPractice(database(), llm, tunables, load, snapshot);
          const q = await practice.next();
          if ("done" in q) return c.json(q);
          return c.json({ ...q, parts: courseParts(q.prompt) });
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
        const practice = await openPractice(database(), llm, tunables, load, snapshot);
        const result = await practice.submit(token, answer, responseTimeMs);
        if (action === "evaluate") {
          const feedback = result.score === 1 ? "" : result.feedback;
          return c.json({ score: result.score, feedback, parts: courseParts(feedback) });
        }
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
