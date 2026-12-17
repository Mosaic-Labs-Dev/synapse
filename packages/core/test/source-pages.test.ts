import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  emptyMap,
  extractMap,
  FakeLlm,
  generateCheckedTextLesson,
  LessonReviews,
  MapStore,
  openDatabase,
  SourcePages,
  utcNow,
  uuidv7,
  type CourseMap,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

// Synthetic page text from the geometry fixture only (#707).
function addLearner(db: ReturnType<typeof openDatabase>): string {
  const id = uuidv7();
  const now = utcNow();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    id,
    now,
    now,
  );
  return id;
}

async function buildCourse(db: ReturnType<typeof openDatabase>, learner: string) {
  const { llm, documents } = geometryCourse();
  const map = await extractMap(llm, documents, emptyMap(), {
    save: new MapStore(db, learner).save,
  });
  return { map, documents };
}

describe("stored source page text", () => {
  let db: ReturnType<typeof openDatabase>;
  let learner: string;
  let pages: SourcePages;
  beforeEach(() => {
    db = openDatabase(":memory:");
    learner = addLearner(db);
    pages = new SourcePages(db);
  });
  afterEach(() => db.close());

  it("stores each uploaded page when the course is built and reads an item's cited pages back", async () => {
    const { map, documents } = await buildCourse(db, learner);
    const volume = map.items.find((i) => i.id === "l2-volume")!;
    const lecture = documents.find((d) => d.name === volume.source!.fileName)!;
    expect(pages.cited(learner, volume.source!.fileName, volume.source!.pages)).toStrictEqual(
      volume.source!.pages.map((page) => ({ page, text: lecture.pages[page - 1] })),
    );
    const stored = db
      .prepare("SELECT COUNT(*) AS n FROM source_page_texts WHERE learner_id = ?")
      .get(learner);
    expect(Number(stored?.n)).toBe(documents.reduce((n, d) => n + d.pages.length, 0));
  });

  it("returns only the requested pages it has, in page order", async () => {
    await buildCourse(db, learner);
    expect(pages.cited(learner, "L2.pdf", [3, 9, 1])).toStrictEqual([
      { page: 1, text: "Lecture 2 — Cuboids" },
      { page: 3, text: expect.stringContaining("cuboid's volume") },
    ]);
    expect(pages.cited(learner, "L2.pdf", [])).toStrictEqual([]);
    expect(pages.cited(learner, "Absent.pdf", [1])).toStrictEqual([]);
  });

  it("skips blank pages and replaces a page written again", async () => {
    await buildCourse(db, learner);
    expect(pages.write(learner, { fileName: "L1.pdf", pages: [" ", "Synthetic page two."] })).toBe(
      1,
    );
    expect(pages.cited(learner, "L1.pdf", [1, 2])).toStrictEqual([
      { page: 1, text: "Lecture 1 — Rectangles" },
      { page: 2, text: "Synthetic page two." },
    ]);
    expect(() => pages.write(learner, { fileName: "Absent.pdf", pages: ["Text."] })).toThrow(
      /source file/,
    );
  });

  it("keeps each learner's pages to that learner", async () => {
    await buildCourse(db, learner);
    const other = addLearner(db);
    expect(pages.cited(other, "L2.pdf", [1, 2, 3])).toStrictEqual([]);
    expect(() => pages.write(other, { fileName: "L2.pdf", pages: ["Other."] })).toThrow();
    await buildCourse(db, other);
    pages.write(other, { fileName: "L2.pdf", pages: ["Other learner's synthetic page."] });
    expect(pages.cited(other, "L2.pdf", [1])).toStrictEqual([
      { page: 1, text: "Other learner's synthetic page." },
    ]);
    expect(pages.cited(learner, "L2.pdf", [1])).toStrictEqual([
      { page: 1, text: "Lecture 2 — Cuboids" },
    ]);
  });

  it("refuses page zero at the table", async () => {
    await buildCourse(db, learner);
    const now = utcNow();
    const course = db.prepare("SELECT id FROM courses WHERE learner_id = ?").get(learner)!.id;
    expect(() =>
      db
        .prepare(
          `INSERT INTO source_page_texts (id, learner_id, course_id, file_name, page, text, created_at, updated_at)
           VALUES (?, ?, ?, 'L1.pdf', 0, 'Cover.', ?, ?)`,
        )
        .run(uuidv7(), learner, course as string, now, now),
    ).toThrow();
  });

  it("sends the stored cited pages to the lesson review", async () => {
    const { map } = await buildCourse(db, learner);
    const item = map.items.find((i) => i.id === "l2-volume")!;
    const lessonMap: CourseMap = { items: [item], edges: [], learnTogether: [] };
    const text = "Find the base area, then multiply it by the height.";
    const check = {
      version: 1,
      format: "free-text",
      answerType: "text",
      prompt: "A cuboid has base area 6 cm² and height 2 cm. What is its volume?",
      itemIds: [item.id],
      rubric: [{ itemId: item.id, marks: 1, criteria: "Give 12 cm³." }],
    };
    const llm = new FakeLlm([
      JSON.stringify({ text }),
      JSON.stringify(check),
      JSON.stringify({ verdict: "supported", problems: [] }),
    ]);
    const result = await generateCheckedTextLesson(
      llm,
      lessonMap,
      item.id,
      new LessonReviews(db),
      learner,
      { sourcePages: pages },
    );
    expect(result.status).toBe("ready");
    const input = JSON.parse(llm.requests[2]!.messages[0]!.content);
    expect(input.item.sourcePages).toStrictEqual(
      pages.cited(learner, "L2.pdf", item.source!.pages),
    );
    expect(input.item.sourcePages[0].text).toContain("Multiply that area by the height.");
  });
});
