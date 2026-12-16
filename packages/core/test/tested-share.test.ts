import { expect, it } from "vitest";
import { AttemptStore, openDatabase, testedShare, TutorLog } from "../src/index.js";

const items = [
  { id: "area", topicId: "rectangles" },
  { id: "perimeter", topicId: "rectangles" },
  { id: "volume", topicId: "cuboids" },
  { id: "units" },
];

function study() {
  const db = openDatabase(":memory:");
  const log = new TutorLog(db);
  const store = new AttemptStore(db);
  const learner = log.localLearner();
  const sessionId = store.startSession(learner);
  return { db, log, store, learner, sessionId };
}

it("counts every item of a marked multi-item question and nothing for a lesson", () => {
  const { log, store, learner, sessionId } = study();
  // One question covers two items; both parts are marked, one wrong.
  const both = log.addQuestion(learner, "Find the area and volume.");
  const area = store.addRubricPart(learner, both, { itemId: "area", marks: 1, criteria: "Area" });
  const volume = store.addRubricPart(learner, both, {
    itemId: "volume",
    marks: 2,
    criteria: "Volume",
  });
  store.addAttempt(learner, {
    sessionId,
    questionId: both,
    response: "24, 70",
    partMarks: [
      { rubricPartId: area, score: 1 },
      { rubricPartId: volume, score: 0 },
    ],
  });
  // "perimeter" was only taught: a question exists but was never answered.
  const taught = log.addQuestion(learner, "Find the perimeter.");
  store.addRubricPart(learner, taught, { itemId: "perimeter", marks: 1, criteria: "Perimeter" });

  const tested = store.testedItemIds(learner);
  expect(tested).toEqual(["area", "volume"]);
  expect(testedShare(items, tested)).toEqual({
    overall: { tested: 2, total: 4, share: 0.5 },
    topics: [
      { topicId: "rectangles", tested: 1, total: 2, share: 0.5 },
      { topicId: "cuboids", tested: 1, total: 1, share: 1 },
      { topicId: null, tested: 0, total: 1, share: 0 },
    ],
  });
});

it("ignores answers without part marks and other learners' marks", () => {
  const { db, log, store, learner, sessionId } = study();
  const question = log.addQuestion(learner, "Name the unit.");
  store.addRubricPart(learner, question, { itemId: "units", marks: 1, criteria: "Unit" });
  store.addAttempt(learner, { sessionId, questionId: question, response: "cm" });

  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    "0190f5a0-0000-7000-8000-000000000001",
    "2026-12-16T00:00:00Z",
    "2026-12-16T00:00:00Z",
  );
  const other = "0190f5a0-0000-7000-8000-000000000001";
  const otherSession = store.startSession(other);
  const otherQuestion = log.addQuestion(other, "Name the unit.");
  const part = store.addRubricPart(other, otherQuestion, {
    itemId: "units",
    marks: 1,
    criteria: "Unit",
  });
  store.addAttempt(other, {
    sessionId: otherSession,
    questionId: otherQuestion,
    response: "cm",
    partMarks: [{ rubricPartId: part, score: 1 }],
  });

  expect(store.testedItemIds(learner)).toEqual([]);
  expect(store.testedItemIds(other)).toEqual(["units"]);
});

it("counts items with no topic in the overall share and ignores unknown IDs", () => {
  const share = testedShare([{ id: "units" }, { id: "area", topicId: "t" }], ["units", "gone"]);
  expect(share.overall).toEqual({ tested: 1, total: 2, share: 0.5 });
  expect(share.topics).toEqual([
    { topicId: null, tested: 1, total: 1, share: 1 },
    { topicId: "t", tested: 0, total: 1, share: 0 },
  ]);
  expect(testedShare([], ["x"]).overall).toEqual({ tested: 0, total: 0, share: null });
});
