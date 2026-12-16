import { expect, it, onTestFinished } from "vitest";
import { AttemptStore, openDatabase, TutorLog } from "../src/index.js";

function example() {
  const db = openDatabase(":memory:");
  onTestFinished(() => db.close());
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const store = new AttemptStore(db);
  const sessionId = store.startSession(learner);
  const questionId = log.addQuestion(learner, "Length?");
  const add = (itemId: string, marks = 1) =>
    store.addRubricPart(learner, questionId, { itemId, marks, criteria: itemId });
  const magnitude = add("magnitude", 2);
  const units = add("units");
  const answer = { sessionId, questionId, response: "2 cm" };
  const parts = [
    { rubricPartId: magnitude, score: 0 },
    { rubricPartId: units, score: 0 },
  ];
  return { db, log, learner, store, add, answer, parts };
}


it("allows missing observations but rolls back partial or contradictory results", () => {
  const { db, learner, store, answer, parts } = example();
  const save = (extra: object) => store.addAttempt(learner, { ...answer, ...extra });
  const missing = save({});
  db.exec("BEGIN");
  expect(() => save({ partMarks: parts.slice(0, 1) })).toThrow(/incomplete/i);
  expect(() => save({ marks: 0 })).toThrow(/incomplete/i);
  expect(() => save({ markingConfidence: 0 })).toThrow(/incomplete/i);
  expect(() => save({ partMarks: parts, marks: 999 })).toThrow(/total/i);
  expect(() => save({ partMarks: parts, marks: 1 })).toThrow(/total/i);
  const marked = save({ partMarks: parts, marks: 0 });
  db.exec("COMMIT");
  expect(store.attempts(learner)).toMatchObject([
    { id: missing, marks: null },
    { id: marked, marks: 0 },
  ]);
  expect(db.prepare("SELECT count(*) AS n FROM answer_part_marks").get()).toEqual({ n: 2 });
});

it("refuses blank and padded item IDs and freezes the rubric at the first answer", () => {
  const { learner, store, add, answer } = example();
  for (const id of [" ", "units ", " new"]) expect(() => add(id)).toThrow(/item/i);
  store.addAttempt(learner, answer);
  expect(() => add("extra")).toThrow(/answer/i);
  expect(store.rubricParts(learner, answer.questionId)).toHaveLength(2);
});

it("does not accept a submission after the session ends", () => {
  const { learner, store, answer } = example();
  store.endSession(learner, answer.sessionId);
  expect(() => store.addAttempt(learner, answer)).toThrow(/session/i);
  expect(store.attempts(learner)).toEqual([]);
});

it("keeps a session open until the clock catches up", () => {
  const { db, learner, store, answer } = example();
  const start = store.sessions(learner)[0]!.startedAt;
  db.prepare("UPDATE sessions SET started_at = ?").run("9999-01-01T00:00:00.000Z");
  expect(() => store.endSession(learner, answer.sessionId)).toThrow(/clock/i);
  expect(store.sessions(learner)[0]?.endedAt).toBeNull();
  db.prepare("UPDATE sessions SET started_at = ?").run(start);
  store.endSession(learner, answer.sessionId);
  expect(store.sessions(learner)[0]?.endedAt).not.toBeNull();
});

it("isolates chat retries from study marks even with the same prompt and text", () => {
  const { learner, store, log, answer, parts } = example();
  store.addAttempt(learner, { ...answer, partMarks: parts });
  expect(log.addAnswer(learner, "Length?", answer.response)).toBe(true);
  expect(log.addAnswer(learner, "Length?", answer.response)).toBe(false);
  expect(log.addAnswer(learner, "Length?", "3 cm")).toBe(true);
  const history = store.attempts(learner);
  expect(history).toHaveLength(3);
  expect(history[1]!.questionId).not.toBe(answer.questionId);
  expect(history[2]).toMatchObject({ questionId: history[1]!.questionId, sessionId: null });
});
