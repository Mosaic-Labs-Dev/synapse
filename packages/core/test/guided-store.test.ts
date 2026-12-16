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

  const guided = "0014_guided_activity.sql";
  copyFileSync(join(MIGRATIONS_DIR, guided), join(dir, guided));
  expect(migrate(db, dir)).toContain(14);
  expect(store.pending()).toStrictEqual({ token, spec: written, difficulty: 0 });
  store.save(token, "ohm", 100, mark);
  expect(attempts.attempts(learner)[0]?.sessionId).toBe(sessionId);
  const previous = store.history();
  expect(migrate(db)).toContain(15);
  expect(store.resume(undefined, true)).toEqual({
    pending: undefined,
    lesson: undefined,
    history: previous,
  });
  expect(store.result(token)).toMatchObject({ answer: "ohm", score: 1 });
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

const teaching = { target: 0, kind: "text", prompt: "Resistance is measured in ohms." } as const;

it("keeps a pending lesson private to the learner, course and mode without recording a visit", () => {
  const { db, store, learner } = setup();
  const other = uuidv7();
  db.prepare("INSERT INTO learners VALUES (?, ?, ?)").run(other, utcNow(), utcNow());
  const lesson = store.publishLesson(teaching, "unit", 0, undefined, "Quietly explain.", true);
  expect(lesson.view).toEqual({ kind: teaching.kind, prompt: teaching.prompt });
  expect(store.resume(undefined, true)).toEqual({ lesson, pending: undefined, history: [] });
  for (const separate of [
    new PracticeStore(db, other, "course"),
    new PracticeStore(db, learner, "other"),
  ]) {
    expect(separate.resume(undefined, true).lesson).toBeUndefined();
    expect(() => separate.resume(lesson.continuation, true)).toThrow(PracticeConflict);
  }
  expect(() => store.resume(undefined, false)).toThrow(PracticeConflict);
  expect(() => store.resume(lesson.continuation, false)).toThrow(PracticeConflict);
  expect(() => store.save(lesson.continuation, "ohm", 100, mark)).toThrow(PracticeConflict);
  expect(db.prepare("SELECT id FROM sessions").all()).toEqual([]);
  expect(db.prepare("SELECT id FROM questions").all()).toEqual([]);
  new TutorLog(db).deleteLearner(learner);
  expect(db.prepare("SELECT id FROM pending_lessons").all()).toEqual([]);
});

it.each([
  "UPDATE pending_lessons SET id = 'changed'",
  "UPDATE pending_lessons SET item_id = 'changed'",
  "UPDATE pending_lessons SET answer_count = 1",
  "UPDATE pending_lessons SET activity = replace(activity, 'ohms', 'volts')",
  "UPDATE pending_lessons SET activity = 'private malformed JSON'",
])("rejects altered lessons on resume and publication (%s)", (sql) => {
  const { db, store } = setup();
  const lesson = store.publishLesson(teaching, "unit", 0, undefined, "", false);
  db.exec(sql);
  expect(() => store.resume(undefined, false)).toThrow(PracticeConflict);
  expect(() => store.publish(written, 0, 0, recall, lesson.continuation)).toThrow(PracticeConflict);
  expect(store.pending()).toBeUndefined();
});

it("keeps the previous lesson and all marks when its replacement fails to save", () => {
  const { db, store } = setup();
  const question = store.publish(written, 0, 0);
  store.save(question.token, "ohm", 100, mark);
  const before = store.history();
  const lesson = store.publishLesson(teaching, "unit", 1, undefined, "Explain it.", true);
  db.exec(`CREATE TEMP TRIGGER fail_activity BEFORE INSERT ON guided_activities
    BEGIN SELECT RAISE(ABORT, 'failed'); END`);
  expect(() => store.publish(written, 0, 1, recall, lesson.continuation)).toThrow(/failed/);
  expect(store.resume(lesson.continuation, true)).toEqual({
    pending: undefined,
    lesson,
    history: before,
  });
  expect(db.prepare("SELECT id FROM sessions").all()).toHaveLength(1);
  expect(() =>
    store.publishLesson({ ...teaching, prompt: "See file.pdf" }, "unit", 1, lesson, "", true),
  ).toThrow(PracticeConflict);
  expect(store.resume(undefined, true).lesson).toEqual(lesson);
});

it("allows only the first writer to consume a continuation, including across connections", () => {
  const dir = mkdtempSync(join(tmpdir(), "guided-race-"));
  const file = join(dir, "grades.db");
  const db = openDatabase(file);
  const second = openDatabase(file);
  try {
    const learner = new TutorLog(db).localLearner();
    const a = new PracticeStore(db, learner, "course");
    const b = new PracticeStore(second, learner, "course");
    const start = b.resume(undefined, true);
    const first = a.publishLesson(teaching, "unit", 0, undefined, "", true);
    expect(() =>
      b.publishLesson(teaching, "unit", start.history.length, start.lesson, "", true),
    ).toThrow(PracticeConflict);
    expect(() => b.publish(written, 0, start.history.length)).toThrow(PracticeConflict);
    const next = b.resume(first.continuation, true);
    const replacement = a.publishLesson(teaching, "unit", 0, first, "Again.", true);
    expect(replacement.continuation).not.toBe(first.continuation);
    expect(() => b.publish(written, 0, 0, recall, next.lesson!.continuation)).toThrow(
      PracticeConflict,
    );
    expect(b.resume(undefined, true).lesson).toEqual(replacement);
    const question = b.publish(written, 0, 0, recall, replacement.continuation);
    expect(() => a.publish(written, 0, 0, recall, replacement.continuation)).toThrow(
      PracticeConflict,
    );
    expect(() => a.publishLesson(teaching, "unit", 0, replacement, "Again.", true)).toThrow(
      PracticeConflict,
    );
    expect(a.resume(undefined, true).pending).toEqual(question);
    expect(db.prepare("SELECT id FROM pending_lessons").all()).toEqual([]);
    expect(db.prepare("SELECT id FROM practice_questions").all()).toHaveLength(1);
  } finally {
    second.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("reports a full database on answer save and leaves the original question recoverable", () => {
  const { db, store } = setup();
  const question = store.publish(written, 0, 0);
  const pages = db.prepare("PRAGMA page_count").get()!.page_count;
  const bytes = Number(db.prepare("PRAGMA page_size").get()!.page_size);
  db.exec("PRAGMA max_page_count = " + pages);
  expect(() => store.save(question.token, "x".repeat(bytes * Number(pages)), 100, mark)).toThrow(
    expect.objectContaining({ code: "ERR_SQLITE_ERROR", errcode: 13 }),
  );
  expect(db.isTransaction).toBe(false);
  expect(store.pending()).toEqual(question);
  expect(store.history()).toEqual([]);
  db.exec("PRAGMA max_page_count = " + Number(pages) * 2);
  expect(store.save(question.token, "ohm", 100, mark)).toMatchObject({ answer: "ohm", score: 1 });
});
