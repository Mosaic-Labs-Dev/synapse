import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  AttemptStore,
  guessingFloor,
  loadTunables,
  MIGRATIONS_DIR,
  migrate,
  openDatabase,
  Question,
  questionForChat,
  questionParams,
  type QuestionSpec,
  startingAbility,
  TutorLog,
  updateAbility,
  utcNow,
  uuidv7,
} from "../src/index.js";

it("preserves older questions and chat writes without inferring difficulty or options", () => {
  const dir = mkdtempSync(join(tmpdir(), "synapse-question-"));
  try {
    for (const file of [
      "0001_learners_questions_answers_notes.sql",
      "0002_sessions_attempts_marks.sql",
    ]) {
      copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
    }
    const db = openDatabase(":memory:", dir);
    const log = new TutorLog(db);
    const learner = uuidv7();
    // The learner an older install made, before access keys (0009) existed.
    db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
      learner,
      utcNow(),
      utcNow(),
    );
    const prompt = "Choose.\n1. Left\n2. Right";
    log.addAnswer(learner, prompt, "Left", "multiple-choice");
    const before = log.answers(learner);

    expect(migrate(db)).toContain(7);
    expect(migrate(db)).toEqual([]);
    expect(log.answers(learner)).toEqual(before);
    const [legacy] = new AttemptStore(db).attemptsWithQuestions(learner);
    expect(legacy?.question).toEqual({
      id: legacy?.questionId,
      format: "multiple-choice",
      difficulty: null,
    });
    log.addAnswer(learner, "Why?", "Because");
    expect(db.prepare("SELECT difficulty, options FROM questions").all()).toEqual([
      { difficulty: null, options: null },
      { difficulty: null, options: null },
    ]);
    expect(() =>
      db.exec("UPDATE questions SET difficulty = 0 WHERE format = 'multiple-choice'"),
    ).toThrow(/CHECK/);
    expect(() => db.exec("UPDATE questions SET options = '[]' WHERE format = 'free-text'")).toThrow(
      /CHECK/,
    );
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const written = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the SI unit of resistance?",
  itemIds: ["resistance"],
  rubric: [{ itemId: "resistance", marks: 1, criteria: "Name the ohm" }],
} satisfies QuestionSpec;
const choice = {
  ...written,
  format: "multiple-choice",
  answerType: "single-choice",
  options: ["volt", "ohm", "ampere", "watt"],
  correctOption: 1,
} satisfies QuestionSpec;

it("reopens both formats with their part marks, A1 floors and original model inputs", async () => {
  const tunables = await loadTunables();
  const prior = startingAbility(tunables);
  const dir = mkdtempSync(join(tmpdir(), "synapse-irt-"));
  const path = join(dir, "study.db");
  try {
    const db = openDatabase(path);
    const learner = new TutorLog(db).localLearner();
    const store = new AttemptStore(db);
    const sessionId = store.startSession(learner);
    const saved = [
      { spec: written, difficulty: 0, floor: 0 },
      { spec: choice, difficulty: 1.2, floor: 1 / 4 },
    ].map(({ spec, difficulty, floor }) => {
      const questionId = store.addGeneratedQuestion(learner, { spec, difficulty });
      const [part] = store.rubricParts(learner, questionId);
      expect(part).toMatchObject(spec.rubric[0]!);
      const answerId = store.addAttempt(learner, {
        questionId,
        sessionId,
        response: "ohm",
        guessing: false,
        partMarks: [{ rubricPartId: part!.id, score: 1 }],
      });
      const original = Question.parse({ ...spec, id: questionId, createdAt: utcNow(), difficulty });
      return { answerId, original, floor };
    });
    db.close();

    const reopened = openDatabase(path);
    try {
      const history = new AttemptStore(reopened);
      const rows = history.attemptsWithQuestions(learner);
      expect(rows.map(({ question: _question, ...attempt }) => attempt)).toEqual(
        history.attempts(learner),
      );
      expect(rows).toHaveLength(saved.length);
      for (const { answerId, original, floor } of saved) {
        const { question } = rows.find((row) => row.id === answerId)!;
        expect(question.id).toBe(original.id);
        expect(question.options).toEqual(original.options);
        expect(guessingFloor(question)).toBe(floor);
        expect(guessingFloor(question)).toBe(guessingFloor(original));
        expect(questionParams(question, tunables)).toEqual(questionParams(original, tunables));
        const marks = history.partMarks(learner, answerId);
        expect(marks).toMatchObject([{ itemId: "resistance", score: 1 }]);
        expect(updateAbility(prior, question, marks[0]!.score, tunables)).toEqual(
          updateAbility(prior, original, 1, tunables),
        );
      }
      const displayed = new TutorLog(reopened).answers(learner).map((a) => a.question);
      expect(displayed).toEqual(
        expect.arrayContaining([written.prompt, questionForChat(choice).prompt]),
      );
    } finally {
      reopened.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("keeps missing C4 distinct from zero for repeated prompts and different learners", async () => {
  const tunables = await loadTunables();
  const db = openDatabase(":memory:");
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const store = new AttemptStore(db);
  const other = uuidv7();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    other,
    utcNow(),
    utcNow(),
  );
  const spec = { ...choice, options: choice.options.slice(0, 2) };
  for (const [id, difficulty] of [
    [learner, null],
    [other, 0],
  ] as const) {
    const questionId = store.addGeneratedQuestion(id, { spec, difficulty });
    store.addAttempt(id, { sessionId: store.startSession(id), questionId, response: "ohm" });
  }
  const rows = store.attemptsWithQuestions(learner);
  expect(rows).toHaveLength(1);
  const { question } = rows[0]!;
  expect(question.difficulty).toBeNull();
  expect(guessingFloor(question)).toBe(1 / spec.options.length);
  expect(() => questionParams(question, tunables)).toThrow(/no difficulty/);
  expect(store.attemptsWithQuestions(other)).toMatchObject([{ question: { difficulty: 0 } }]);
  db.close();
});

it("rejects invalid specs and estimates before saving and rolls back partial rubrics", () => {
  const db = openDatabase(":memory:");
  const learner = new TutorLog(db).localLearner();
  const store = new AttemptStore(db);
  for (const difficulty of [NaN, Infinity]) {
    expect(() => store.addGeneratedQuestion(learner, { spec: written, difficulty })).toThrow();
  }
  const invalid = { ...choice, options: ["ohm", " ohm "] };
  expect(() => store.addGeneratedQuestion(learner, { spec: invalid, difficulty: 0 })).toThrow();

  const spec = {
    ...written,
    itemIds: [...written.itemIds, "symbol"],
    rubric: [...written.rubric, { itemId: "symbol", marks: 1, criteria: "Give the symbol" }],
  };
  db.exec(`CREATE TRIGGER reject_symbol BEFORE INSERT ON rubric_parts WHEN NEW.item_id = 'symbol'
    BEGIN SELECT RAISE(ABORT, 'second part failed'); END;`);
  db.exec("BEGIN");
  const sessionId = store.startSession(learner);
  expect(() => store.addGeneratedQuestion(learner, { spec, difficulty: 0 })).toThrow(
    /second part failed/,
  );
  db.exec("COMMIT");
  expect(store.sessions(learner)).toMatchObject([{ id: sessionId }]);
  expect(db.prepare("SELECT id FROM questions").all()).toEqual([]);
  expect(db.prepare("SELECT id FROM rubric_parts").all()).toEqual([]);
  db.close();
});

it("fails explicitly on corrupt options without breaking the existing history reader", () => {
  const db = openDatabase(":memory:");
  const learner = new TutorLog(db).localLearner();
  const store = new AttemptStore(db);
  const questionId = store.addGeneratedQuestion(learner, { spec: choice, difficulty: -1 });
  store.addAttempt(learner, {
    sessionId: store.startSession(learner),
    questionId,
    response: "volt",
  });
  for (const options of ["invalid JSON", "[]", "null", '["ohm", " ohm "]']) {
    db.prepare("UPDATE questions SET options = ? WHERE id = ?").run(options, questionId);
    expect(() => store.attemptsWithQuestions(learner)).toThrow();
    expect(db.isTransaction).toBe(false);
    expect(store.attempts(learner)).toHaveLength(1);
  }
  db.close();
});

it("keeps the history order and snapshot across tied attempts and a concurrent change", () => {
  const dir = mkdtempSync(join(tmpdir(), "synapse-history-"));
  const path = join(dir, "study.db");
  const db = openDatabase(path);
  const writer = openDatabase(path);
  try {
    const learner = new TutorLog(db).localLearner();
    const store = new AttemptStore(db);
    const questionId = store.addGeneratedQuestion(learner, { spec: choice, difficulty: 0 });
    const sessionId = store.startSession(learner);
    for (const response of ["volt", "ohm"]) {
      store.addAttempt(learner, { sessionId, questionId, response });
    }
    db.prepare("UPDATE answers SET created_at = ?").run(utcNow());
    const history = store.attempts(learner);
    const read = store.attempts.bind(store);
    vi.spyOn(store, "attempts").mockImplementationOnce((id) => {
      const result = read(id);
      writer.prepare("UPDATE questions SET difficulty = ? WHERE id = ?").run(-1, questionId);
      return result;
    });
    const rows = store.attemptsWithQuestions(learner);
    expect(rows.map((a) => a.id)).toEqual(history.map((a) => a.id));
    expect(rows.map((a) => a.question.difficulty)).toEqual([0, 0]);
    expect(store.attemptsWithQuestions(learner).map((a) => a.question.difficulty)).toEqual([
      -1, -1,
    ]);
  } finally {
    writer.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
