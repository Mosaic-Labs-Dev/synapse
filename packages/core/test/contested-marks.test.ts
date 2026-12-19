import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  AttemptStore,
  ContestedMarks,
  exportLearner,
  openDatabase,
  TutorLog,
  utcNow,
  uuidv7,
  type QuestionSpec,
} from "../src/index.js";

const spec = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the SI unit of resistance?",
  itemIds: ["resistance", "units"],
  rubric: [
    { itemId: "resistance", marks: 1, criteria: "Name the ohm" },
    { itemId: "units", marks: 1, criteria: "Give the symbol" },
  ],
} satisfies QuestionSpec;

function addLearner(db: DatabaseSync) {
  const id = uuidv7();
  const now = utcNow();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    id,
    now,
    now,
  );
  return id;
}

/** One marked answer with a part mark per rubric part. */
function markedAnswer(store: AttemptStore, learnerId: string) {
  const questionId = store.addGeneratedQuestion(learnerId, { spec, difficulty: 0 });
  const [first, second] = store.rubricParts(learnerId, questionId);
  return store.addAttempt(learnerId, {
    sessionId: store.startSession(learnerId),
    questionId,
    response: "ohm",
    marks: 1,
    markingConfidence: 1,
    partMarks: [
      { rubricPartId: first!.id, score: 1, feedback: "Correct" },
      { rubricPartId: second!.id, score: 0, feedback: "No symbol" },
    ],
  });
}

function setup() {
  const db = openDatabase(":memory:");
  const learner = new TutorLog(db).localLearner();
  const store = new AttemptStore(db);
  return { db, learner, store, contests: new ContestedMarks(db) };
}

describe("contested marks", () => {
  it("leaves an uncontested answer unflagged", () => {
    const { db, learner, store, contests } = setup();
    const answerId = markedAnswer(store, learner);
    expect(contests.isContested(learner, answerId)).toBe(false);
    expect(contests.forAnswer(learner, answerId)).toBeNull();
    expect(contests.list(learner)).toEqual([]);
    db.close();
  });

  it("flags a contested answer and keeps its original marks unchanged", () => {
    const { db, learner, store, contests } = setup();
    const answerId = markedAnswer(store, learner);
    const answers = db.prepare("SELECT * FROM answers ORDER BY id").all();
    const parts = db.prepare("SELECT * FROM answer_part_marks ORDER BY id").all();

    const id = contests.contest(learner, answerId, "  The symbol was in my answer  ");

    expect(contests.isContested(learner, answerId)).toBe(true);
    const contest = contests.forAnswer(learner, answerId);
    expect(contest).toMatchObject({ id, answerId, reason: "The symbol was in my answer" });
    expect(contest!.questionId).toBe(store.attempts(learner)[0]!.questionId);
    expect(contest!.createdAt).toMatch(/Z$/);
    expect(db.prepare("SELECT * FROM answers ORDER BY id").all()).toEqual(answers);
    expect(db.prepare("SELECT * FROM answer_part_marks ORDER BY id").all()).toEqual(parts);
    db.close();
  });

  it("stores a UUIDv7 ID, the learner and UTC times, with no reason when none is given", () => {
    const { db, learner, store, contests } = setup();
    const answerId = markedAnswer(store, learner);
    const id = contests.contest(learner, answerId, "   ");
    const row = db.prepare("SELECT * FROM contested_marks").get() as Record<string, unknown>;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(row).toMatchObject({ id, learner_id: learner, answer_id: answerId, reason: null });
    expect(row.created_at).toBe(row.updated_at);
    expect(new Date(row.created_at as string).toISOString()).toBe(row.created_at);
    db.close();
  });

  it("flags an answer once", () => {
    const { db, learner, store, contests } = setup();
    const answerId = markedAnswer(store, learner);
    const first = contests.contest(learner, answerId, "First");
    expect(contests.contest(learner, answerId, "Second")).toBe(first);
    expect(contests.list(learner)).toMatchObject([{ id: first, reason: "First" }]);
    db.close();
  });

  it("keeps contests per learner", () => {
    const { db, learner, store, contests } = setup();
    const other = addLearner(db);
    const mine = markedAnswer(store, learner);
    const theirs = markedAnswer(store, other);
    contests.contest(learner, mine);

    expect(contests.isContested(other, mine)).toBe(false);
    expect(contests.list(other)).toEqual([]);
    expect(() => contests.contest(other, mine)).toThrow(/No answer/);
    expect(() => contests.contest(learner, theirs)).toThrow(/No answer/);
    expect(() => contests.contest(learner, uuidv7())).toThrow(/No answer/);
    expect(contests.list(learner)).toMatchObject([{ answerId: mine }]);
    expect(exportLearner(db, learner).tables.contested_marks).toHaveLength(1);
    expect(exportLearner(db, other).tables.contested_marks).toEqual([]);
    db.close();
  });

  it("is deleted with the learner", () => {
    const { db, learner, store, contests } = setup();
    contests.contest(learner, markedAnswer(store, learner));
    db.prepare("DELETE FROM learners WHERE id = ?").run(learner);
    expect(db.prepare("SELECT count(*) AS n FROM contested_marks").get()).toEqual({ n: 0 });
    db.close();
  });
});
