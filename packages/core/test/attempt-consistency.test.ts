import { expect, it, onTestFinished, vi } from "vitest";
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
    store.addRubricPart(learner, questionId, { itemId, marks, criteria: "Correct value" });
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
  const history = store.attempts(learner);
  expect(history).toHaveLength(2);
  expect(history.find((a) => a.id === missing)?.marks).toBeNull();
  expect(history.find((a) => a.id === marked)?.marks).toBe(0);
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
  const chat = history.filter((a) => a.sessionId === null);
  expect(chat).toHaveLength(2);
  expect(chat[0]!.questionId).not.toBe(answer.questionId);
  expect(chat[1]!.questionId).toBe(chat[0]!.questionId);
});

it("compares earned points by part ID and allows binary rounding in a decimal total", () => {
  const { learner, store, answer, parts } = example();
  const partMarks = parts.map((part) => ({ ...part, score: 0.1 })).reverse();
  store.addAttempt(learner, { ...answer, partMarks, marks: 0.3 });
  expect(() => store.addAttempt(learner, { ...answer, partMarks, marks: 0.31 })).toThrow(/total/i);
  const mixed = [{ ...parts[1]!, score: 0.5 }, parts[0]!];
  store.addAttempt(learner, { ...answer, partMarks: mixed, marks: 0.5 });
  expect(store.attempts(learner)).toHaveLength(2);
});

it("keeps a session-only response distinct from an identical chat reply", () => {
  const { store, learner, log, answer } = example();
  const questionId = log.addQuestion(learner, "Width?");
  store.addAttempt(learner, { ...answer, questionId });
  expect(log.addAnswer(learner, "Width?", answer.response)).toBe(true);
  expect(log.addAnswer(learner, "Width?", answer.response)).toBe(false);
  const chat = store.attempts(learner).find((a) => a.sessionId === null)!;
  expect(chat.questionId).not.toBe(questionId);
  expect(() =>
    store.addRubricPart(learner, chat.questionId, {
      itemId: "width",
      marks: 1,
      criteria: "Width",
    }),
  ).toThrow(/answer/i);
});

it("replays the last chat turn and attaches the next reply to it across a study question", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { learner, store, log } = example();
  const start = Date.now();
  vi.setSystemTime(start + 1);
  const turn = { requestId: "first", question: "How long?" };
  expect(log.askQuestion(learner, turn)).toBe("How long?");
  const chat = log.lastQuestion(learner)!.id;
  vi.setSystemTime(start + 2);
  const study = log.addQuestion(learner, "Width?");
  store.addRubricPart(learner, study, { itemId: "width", marks: 1, criteria: "Width" });
  vi.setSystemTime(start + 3);
  expect(log.askQuestion(learner, turn)).toBe("How long?");
  log.askQuestion(learner, { question: "Next?", previousAnswer: "2 cm" });
  expect(store.attempts(learner)).toMatchObject([{ questionId: chat, response: "2 cm" }]);
  expect(log.askQuestion(learner, turn)).toEqual({ stale: true, prompt: "How long?" });
});
