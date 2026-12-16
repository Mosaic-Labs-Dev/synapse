import { practiceSnapshot, courseExamples, emptyMap, type Store } from "@synapse/core";
import { courseParts } from "@synapse/ui/course";
import type { Hono } from "hono";

/** The same local record as first upload. No course contents in navigable URLs,
 * page source or error messages. Review does not require a configured model. */
export function mountCourseReview(app: Hono, store: Store) {
  app.use("/api/course/*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    const url = new URL(c.req.url);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || c.req.header("origin") !== url.origin)
      return c.text("Use the local app.", 403);
    if (c.req.header("content-type")?.split(";")[0]?.trim() !== "application/json")
      return c.text("Expected JSON.", 400);
    await next();
  });

  for (const action of ["example", "compare"] as const) {
    app.post("/api/course/" + action, async (c) => {
      const input: unknown = await c.req.json().catch(() => null);
      const invalid = () => c.text("Invalid request.", 400);
      if (!input || typeof input !== "object" || Array.isArray(input)) return invalid();
      const { after, token, answer } = input as Record<string, unknown>;
      type Course = ReturnType<typeof courseExamples>;
      let read: (course: Course) => ReturnType<Course["next"] | Course["compare"]>;
      if (action === "example") {
        if (Object.keys(input).some((key) => key !== "after")) return invalid();
        if (after !== undefined && (typeof after !== "string" || !after.trim())) return invalid();
        read = (course) => course.next(after);
      } else if (
        Object.keys(input).length !== 2 ||
        typeof token !== "string" ||
        !token.trim() ||
        typeof answer !== "string" ||
        !answer.trim()
      )
        return invalid();
      else read = (course) => course.compare(token, answer);

      try {
        const data = await store.load("dev");
        if (data && data.learner.studentId !== "dev") return c.text("Course unavailable.", 409);
        if (data) c.header("X-Vanilla-Course", practiceSnapshot(data));
        const examples = courseExamples("dev", data?.map ?? emptyMap());
        const result = read(examples);
        if (!result) return c.text("Course changed. Reopen this course.", 409);
        if ("done" in result) return c.json(result);
        const parts = courseParts("prompt" in result ? result.prompt : result.quote);
        return c.json({ ...result, parts });
      } catch {
        return c.text("Could not read the saved course.", 500);
      }
    });
  }
}
