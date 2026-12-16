import { copyFileSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { PracticeConflict, PracticeStore } from "../src/db/practice-store.js";
import {
  AttemptStore,
  guessingFloor,
  markChoice,
  MIGRATIONS_DIR,
  migrate,
  openDatabase,
  type QuestionSpec,
  questionForChat,
  TutorLog,
  utcNow,
  uuidv7,
} from "../src/index.js";

const written = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "Unit of resistance?",
  itemIds: ["unit"],
  rubric: [{ itemId: "unit", marks: 1, criteria: "Name the ohm." }],
} satisfies QuestionSpec;
const choice = {
  ...written,
  format: "multiple-choice",
  answerType: "single-choice",
  options: ["ohm", "volt\n1. per metre"],
  correctOption: 0,
} satisfies QuestionSpec;
const privateData = JSON.stringify({ kind: "choice", distractors: ["", "Electric field"] });
const recall = JSON.stringify({ kind: "memory", tag: "memorisation" });
const mark = { parts: [{ itemId: "unit", score: 1, feedback: "Correct.", markingConfidence: 1 }] };

function setup(migrationsDir?: string) {
  const db = openDatabase(":memory:", migrationsDir);
  onTestFinished(() => db.close());
  const learner = new TutorLog(db).localLearner();
  return { db, learner, store: new PracticeStore(db, learner, "course") };
}

it("upgrades an open free-text session and preserves its original digest and position", () => {
  const dir = mkdtempSync(join(tmpdir(), "guided-upgrade-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of readdirSync(MIGRATIONS_DIR)) {
    if (file.endsWith(".sql") && file < "0014_")
      copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
  }
  const { db, learner, store } = setup(dir);
  const attempts = new AttemptStore(db);
  const sessionId = attempts.startSession(learner);
  const questionId = attempts.addGeneratedQuestion(learner, { spec: written, difficulty: 0 });
  const part = attempts.rubricParts(learner, questionId)[0]!;
  const token = uuidv7();
  // SHA-256 of [written, 0] as serialized by the pre-0014 store.
  const digest = "cb1b5ca80b71897b96d6f81469187595d405af7c1307eed817fcfe245425f227";
  db.prepare(
    `INSERT INTO practice_questions
       (id, learner_id, course_digest, position, session_id, question_id,
        rubric_part_id, spec_digest, created_at, updated_at)
     VALUES (?, ?, 'course', 0, ?, ?, ?, ?, ?, ?)`,
  ).run(token, learner, sessionId, questionId, part.id, digest, utcNow(), utcNow());

  expect(migrate(db)).toContain(14);
  expect(store.pending()).toStrictEqual({ token, spec: written, difficulty: 0 });
  store.save(token, "ohm", 100, mark);
  expect(attempts.attempts(learner)[0]?.sessionId).toBe(sessionId);
  const next = store.publish(written, 0, 1, recall);
  expect(store.pending()?.activity).toBe(recall);
  store.save(next.token, "ohm", 100, mark);
  expect(store.history().map((entry) => entry.activity)).toEqual([undefined, recall]);
  expect(store.history()[0]?.question).toEqual({
    id: questionId,
    format: "free-text",
    difficulty: 0,
  });
  db.exec("DELETE FROM guided_activities");
  expect(() => store.history()).toThrow(PracticeConflict);
});

it("resumes a private choice, exposes only the displayed prompt to chat and replays one marked review", () => {
  const { db, learner, store } = setup();
  const pending = store.publish(choice, -1, 0, privateData);
  const resumed = new PracticeStore(db, learner, "course");
  expect(resumed.pending()).toEqual({
    token: pending.token,
    spec: choice,
    difficulty: -1,
    activity: privateData,
  });
  expect(resumed.publish(written, 0, 0, recall)).toEqual(pending);
  expect(resumed.history()).toEqual([]);
  const chat = new TutorLog(db);
  const shown = questionForChat(choice).prompt;
  expect(chat.lastQuestion(learner)).toEqual({
    id: expect.any(String),
    format: choice.format,
    prompt: shown,
  });
  chat.addAnswer(learner, shown, "chat response");
  expect(resumed.history()).toEqual([]);

  const result = resumed.save(pending.token, "0", 120, markChoice(pending.spec, 0));
  expect(result).toEqual({ answer: "0", score: 1, feedback: "Correct.", itemId: "unit" });
  expect(store.save(pending.token, "0", 200, mark)).toEqual(result);
  expect(() => store.save(pending.token, "1", 200, mark)).toThrow(PracticeConflict);
  const reviewedAt = "2026-01-02T03:04:05.000Z";
  db.prepare("UPDATE answers SET created_at = ? WHERE response = '0'").run(reviewedAt);
  const history = store.history();
  expect(history).toEqual([
    {
      itemId: "unit",
      score: 1,
      reviewedAt,
      activity: privateData,
      question: {
        id: expect.any(String),
        format: choice.format,
        difficulty: -1,
        options: choice.options,
      },
    },
  ]);
  expect(guessingFloor(history[0]!.question)).toBe(1 / choice.options.length);
  expect(() => store.publish(choice, 0, 0)).toThrow(PracticeConflict);
});

it.each([
  "UPDATE questions SET prompt = 'different'",
  "UPDATE questions SET options = 'null'",
  "UPDATE questions SET options = 'invalid JSON'",
  "UPDATE rubric_parts SET criteria = 'different'",
  "UPDATE guided_activities SET choice_stem = 'different'",
  "UPDATE guided_activities SET correct_option = 1",
  "UPDATE guided_activities SET activity = '{}'",
  "DELETE FROM guided_activities",
])("rejects changed practice data before display or submission (%s)", (sql) => {
  const { db, store } = setup();
  const { token } = store.publish(choice, 0, 0, privateData);
  db.exec(sql);
  expect(() => store.pending()).toThrow(PracticeConflict);
  expect(() => store.save(token, "0", 100, mark)).toThrow(PracticeConflict);
  expect(db.prepare("SELECT id FROM answers").all()).toEqual([]);
});

it("keeps activity bound to the same learner and course and deletes it with the turn", () => {
  const { db, store, learner } = setup();
  const other = uuidv7();
  db.prepare("INSERT INTO learners VALUES (?, ?, ?)").run(other, utcNow(), utcNow());
  const turn = store.publish(choice, 0, 0);
  expect(store.pending()).toStrictEqual({ token: turn.token, spec: choice, difficulty: 0 });
  expect(new PracticeStore(db, other, "course").pending()).toBeUndefined();
  expect(new PracticeStore(db, learner, "other").pending()).toBeUndefined();
  expect(() => db.prepare("UPDATE guided_activities SET learner_id = ?").run(other)).toThrow(
    /FOREIGN KEY/,
  );
  db.exec("DELETE FROM practice_questions");
  expect(db.prepare("SELECT id FROM guided_activities").all()).toEqual([]);
  store.publish(written, 0, 0, recall);
  new TutorLog(db).deleteLearner(learner);
  expect(db.prepare("SELECT id FROM guided_activities").all()).toEqual([]);
});

it("rejects multiple items, invalid keys and unreadable private data before publishing", () => {
  const { db, store } = setup();
  for (const spec of [written, choice]) {
    const multi = {
      ...spec,
      itemIds: [...spec.itemIds, "symbol"],
      rubric: [...spec.rubric, { itemId: "symbol", marks: 1, criteria: "Name the symbol." }],
    };
    expect(() => store.publish(multi, 0, 0)).toThrow(PracticeConflict);
  }
  expect(() => store.publish(written, 0, 0, "invalid JSON")).toThrow(PracticeConflict);
  expect(() => store.publish({ ...choice, correctOption: choice.options.length }, 0, 0)).toThrow(
    PracticeConflict,
  );
  expect(db.prepare("SELECT id FROM sessions").all()).toEqual([]);
});

it("rolls back the entire turn when the private record fails", () => {
  const { db, store } = setup();
  db.exec(`CREATE TEMP TRIGGER fail_activity BEFORE INSERT ON guided_activities
    BEGIN SELECT RAISE(ABORT, 'failed'); END`);
  expect(() => store.publish(written, 0, 0, recall)).toThrow(/failed/);
  expect(store.pending()).toBeUndefined();
  expect(db.prepare("SELECT id FROM questions").all()).toEqual([]);
  expect(db.prepare("SELECT id FROM sessions").all()).toEqual([]);
});
