import { expect, it } from "vitest";
import {
  buildCoursePass,
  CourseBuildReplies,
  emptyMap,
  extractMap,
  openDatabase,
  TutorLog,
  type ExtractedCourse,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

it("builds the same course one model request at a time, reusing stored replies", async () => {
  const direct = await extractMap(geometryCourse().llm, geometryCourse().documents, emptyMap(), {
    embedder: null,
  });

  const fixture = geometryCourse();
  const db = openDatabase(":memory:");
  const replies = new CourseBuildReplies(db, new TutorLog(db).localLearner());
  let saved: ExtractedCourse | undefined;
  let passes = 0;
  for (;;) {
    const pass = await buildCoursePass(fixture.documents, replies, async (c) => {
      saved = c;
    });
    passes++;
    if (pass.status === "built") break;
    expect(pass.pending.length).toBeGreaterThan(0);
    expect(pass.pending.length).toBeLessThanOrEqual(3);
    // The chat model answers each pending request.
    for (const { id, request } of pass.pending) {
      replies.put(id, (await fixture.llm.complete(request)).text);
    }
    expect(passes).toBeLessThan(100);
  }
  expect(saved!.map).toEqual(direct);
  expect(passes).toBeGreaterThan(1);
});
