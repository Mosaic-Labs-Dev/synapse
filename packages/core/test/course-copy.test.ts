// A built course is saved to its file and copied into the SQLite map store
// under its name (ADR-0154, #417).
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  courseCopy,
  emptyMap,
  extractMap,
  initialCourse,
  MapStore,
  openDatabase,
  TutorLog,
  type ExtractedCourse,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

async function built(): Promise<ExtractedCourse> {
  const { llm, documents } = geometryCourse();
  let course!: ExtractedCourse;
  await extractMap(llm, documents, emptyMap(), {
    async save(result) {
      course = result;
    },
  });
  return course;
}

describe("courseCopy", () => {
  let dir: string;
  let db: ReturnType<typeof openDatabase>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "vanilla-course-copy-"));
    db = openDatabase(":memory:");
  });
  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const store = (name: string) => new MapStore(db, new TutorLog(db).localLearner(), name);

  it("saves the course file and the same map in the database", async () => {
    const course = await built();
    await initialCourse(
      dir,
      "labour",
      courseCopy(() => db, "labour"),
    ).save(course);
    const file = JSON.parse(readFileSync(join(dir, "labour.json"), "utf8"));
    expect(store("labour").readMap()).toEqual(file.map);
    expect(store("labour").read()!.papers).toEqual(course.papers);
    expect(store("labour").uncoveredSections()).toEqual(course.uncoveredSections);
    expect(store("").readMap()).toBeNull();
  });

  it("keeps several courses for one learner apart", async () => {
    const course = await built();
    await initialCourse(
      dir,
      "labour",
      courseCopy(() => db, "labour"),
    ).save(course);
    await initialCourse(
      dir,
      "macro",
      courseCopy(() => db, "macro"),
    ).save(course);
    expect(store("labour").readMap()).toEqual(course.map);
    expect(store("macro").readMap()).toEqual(course.map);
  });

  it("keeps the course file when the database copy fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const course = await built();
    const failing = courseCopy(() => {
      throw new Error("locked");
    }, "labour");
    await initialCourse(dir, "labour", failing).save(course);
    expect(JSON.parse(readFileSync(join(dir, "labour.json"), "utf8")).map).toEqual(course.map);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("refuses a second course with the same name and keeps the first", async () => {
    const course = await built();
    await courseCopy(() => db, "labour")(course);
    const before = store("labour").read();
    await expect(courseCopy(() => db, "labour")(course)).rejects.toThrow(/UNIQUE/);
    expect(store("labour").read()).toStrictEqual(before);
  });
});
