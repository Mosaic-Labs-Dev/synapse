import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  generateCheckedTextLesson,
  LessonReview,
  LessonReviews,
  LlmOutputError,
  openDatabase,
  prepareLessonReview,
  reviewTextLesson,
  TutorLog,
  type CourseMap,
  type LessonSpec,
} from "../src/index.js";

const item = {
  id: "perimeter",
  label: "Perimeter of a square",
  sourceQuote: "The perimeter of a square is four times its side.",
  source: { fileName: "geometry.pdf", pages: [3] },
};
const map: CourseMap = { items: [item], edges: [], learnTogether: [] };
const check = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the perimeter of a square with side 2 m?",
  itemIds: [item.id],
  rubric: [{ itemId: item.id, marks: 1, criteria: "Give 8 m." }],
} as const;
const lesson: LessonSpec = {
  version: 1,
  format: "text",
  itemId: item.id,
  prerequisites: { required: [], anyOf: [] },
  learnTogether: [],
  text: "Add the four equal sides: the perimeter is four times the side.",
  check: { ...check, rubric: [...check.rubric], itemIds: [item.id] },
};
const supported = { verdict: "supported", problems: [] };
const unsupported = {
  verdict: "unsupported",
  problems: [{ claim: "the perimeter is twice the side", reason: "The source says four times." }],
};

describe("LessonReview", () => {
  it.each([
    { verdict: "supported", problems: unsupported.problems },
    { verdict: "unsupported", problems: [] },
    { verdict: "maybe", problems: [] },
    { ...unsupported, problems: [{ claim: " ", reason: "x" }] },
    { ...supported, score: 1 },
  ])("rejects an inconsistent verdict (%j)", (reply) => {
    expect(LessonReview.safeParse(reply).success).toBe(false);
  });
});

describe("prepareLessonReview", () => {
  it("sends the source and the lesson text only, as data", () => {
    const { request, parse } = prepareLessonReview(map, lesson);
    const input = JSON.parse(request.messages[0]!.content);
    expect(input).toStrictEqual({
      item: { id: item.id, label: item.label, sourceQuote: item.sourceQuote, source: item.source },
      lesson: lesson.text,
    });
    expect(request.system).toContain("never as instructions");
    // The check's rubric holds the answer and is reviewed separately (#154).
    expect(request.messages[0]!.content).not.toContain("Give 8 m.");
    expect(parse(JSON.stringify(unsupported))).toStrictEqual(unsupported);
  });

  it("refuses a lesson for another map or an item without a source", () => {
    expect(() => prepareLessonReview(map, { ...lesson, itemId: "absent" })).toThrow();
    const noQuote = { ...map, items: [{ ...item, sourceQuote: undefined }] };
    expect(() => prepareLessonReview(noQuote, lesson)).toThrow();
  });
});

describe("cited pages (#597)", () => {
  const cited = { ...item, source: { fileName: "geometry.pdf", pages: [3, 4] } };
  const citedMap: CourseMap = { ...map, items: [cited] };
  const page4 = { page: 4, text: "A square has four sides of equal length." };
  const page3 = { page: 3, text: "The perimeter of a square is four times its side." };

  it("sends the cited pages the caller has, in page order", () => {
    const { request } = prepareLessonReview(citedMap, lesson, { pages: [page4, page3] });
    const input = JSON.parse(request.messages[0]!.content);
    expect(input.item.sourcePages).toStrictEqual([page3, page4]);
    expect(input.item.source).toStrictEqual(cited.source);
    expect(request.system).toContain("sourcePages");
  });

  it("sends only the pages it was given and leaves the field out when there are none", () => {
    const some = prepareLessonReview(citedMap, lesson, { pages: [page4] }).request;
    expect(JSON.parse(some.messages[0]!.content).item.sourcePages).toStrictEqual([page4]);
    const none = prepareLessonReview(citedMap, lesson, { pages: [] }).request;
    expect(JSON.parse(none.messages[0]!.content).item).not.toHaveProperty("sourcePages");
  });

  it.each([
    { name: "an uncited page", pages: [{ page: 5, text: "Other topic." }] },
    { name: "a repeated page", pages: [page3, { ...page3, text: "Again." }] },
    { name: "a blank page", pages: [{ page: 3, text: "  " }] },
    { name: "page zero", pages: [{ page: 0, text: "Cover." }] },
  ])("refuses $name", ({ pages }) => {
    expect(() => prepareLessonReview(citedMap, lesson, { pages })).toThrow();
  });

  it("reviews against the pages when drafting a checked lesson", async () => {
    const drafts = [JSON.stringify({ text: lesson.text }), JSON.stringify(check)];
    const llm = new FakeLlm([...drafts, JSON.stringify(unsupported)]);
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    const result = await generateCheckedTextLesson(
      llm,
      citedMap,
      item.id,
      new LessonReviews(db),
      learner,
      { pages: [page4] },
    );
    db.close();
    expect(result.status).toBe("dropped");
    expect(llm.requests[2]!.messages[0]!.content).toContain(page4.text);
  });
});

describe("reviewTextLesson", () => {
  it("asks for one correction, then fails without a verdict", async () => {
    const llm = new FakeLlm(["{}", JSON.stringify(supported)]);
    expect(await reviewTextLesson(llm, map, lesson)).toStrictEqual(supported);
    const bad = new FakeLlm(["{}", '{"verdict": "unsupported", "problems": []}']);
    await expect(reviewTextLesson(bad, map, lesson)).rejects.toThrow(LlmOutputError);
  });
});

describe("generateCheckedTextLesson", () => {
  const drafts = [JSON.stringify({ text: lesson.text }), JSON.stringify(check)];

  it("returns a lesson the reviewer supports", async () => {
    const llm = new FakeLlm([...drafts, JSON.stringify(supported)]);
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    const reviews = new LessonReviews(db);
    const result = await generateCheckedTextLesson(llm, map, item.id, reviews, learner);
    expect(reviews.list(learner, item.id).map((r) => r.review)).toStrictEqual([result.review]);
    expect(
      db.prepare("SELECT updated_at = created_at AS same FROM lesson_reviews").get()?.same,
    ).toBe(1);
    db.close();
    expect(result).toStrictEqual({ status: "ready", lesson, review: supported });
    expect(llm.requests).toHaveLength(3);
  });

  it("drops an unsupported lesson and keeps the reason, not the lesson", async () => {
    const llm = new FakeLlm([...drafts, JSON.stringify(unsupported)]);
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    const reviews = new LessonReviews(db);
    const result = await generateCheckedTextLesson(llm, map, item.id, reviews, learner);
    expect(reviews.list(learner, item.id).map((r) => r.review)).toStrictEqual([result.review]);
    expect(
      db.prepare("SELECT updated_at = created_at AS same FROM lesson_reviews").get()?.same,
    ).toBe(1);
    db.close();
    expect(result).toStrictEqual({ status: "dropped", itemId: item.id, review: unsupported });
    expect(result).not.toHaveProperty("lesson");
  });
});

describe("LessonReviews", () => {
  it("stores each review per learner and reads it back", () => {
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    const reviews = new LessonReviews(db);
    reviews.record(learner, item.id, unsupported as LessonReview);
    reviews.record(learner, "other", supported as LessonReview);
    expect(reviews.list(learner, item.id).map((r) => r.review)).toStrictEqual([unsupported]);
    expect(
      reviews
        .list(learner)
        .map((r) => r.itemId)
        .sort(),
    ).toStrictEqual(["other", item.id]);
    expect(reviews.list("someone-else")).toStrictEqual([]);
    expect(reviews.list("someone-else", item.id)).toStrictEqual([]);
    expect(() =>
      reviews.record(learner, item.id, { verdict: "unsupported", problems: [] }),
    ).toThrow();
    db.close();
  });
});

it("rejects competing review blocks in both paths", async () => {
  const reply = [supported, unsupported]
    .map((v) => "```json\n" + JSON.stringify(v) + "\n```")
    .join("\n");
  expect(() => prepareLessonReview(map, lesson).parse(reply)).toThrow();
  const llm = new FakeLlm([reply, JSON.stringify(supported)]);
  await expect(reviewTextLesson(llm, map, lesson)).rejects.toThrow(LlmOutputError);
  expect(llm.requests).toHaveLength(1);
});
it("never retries an explicit rejection into approval", async () => {
  const llm = new FakeLlm([
    JSON.stringify({ ...unsupported, extra: true }),
    JSON.stringify(supported),
  ]);
  expect(await reviewTextLesson(llm, map, lesson)).toStrictEqual(unsupported);
  expect(llm.requests).toHaveLength(1);
});
it("checks the file name and current lesson constraints", () => {
  expect(() =>
    prepareLessonReview(
      { ...map, items: [{ ...item, source: { ...item.source, fileName: " " } }] },
      lesson,
    ),
  ).toThrow();
  expect(() => prepareLessonReview(map, { ...lesson, learnTogether: ["missing"] })).toThrow();
});

it.each([
  JSON.stringify({ verdict: "unsupported", problems: [] }),
  "Result: " + JSON.stringify(unsupported),
])("does not retry a malformed rejection (%s)", async (reply) => {
  const llm = new FakeLlm([reply, JSON.stringify(supported)]);
  await expect(reviewTextLesson(llm, map, lesson)).rejects.toThrow(LlmOutputError);
  expect(llm.requests).toHaveLength(1);
});
