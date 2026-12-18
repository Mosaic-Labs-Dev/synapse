import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  AttemptStore,
  markChoice,
  MIGRATIONS_DIR,
  migrate,
  openDatabase,
  TutorLog,
  utcNow,
  uuidv7,
  type QuestionSpec,
} from "../src/index.js";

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

// Pin the starting version even after later migrations ship.
function legacyDatabase(...additionalFiles: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "vanilla-0001-"));
  try {
    for (const file of ["0001_learners_questions_answers_notes.sql", ...additionalFiles]) {
      copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
    }
    return openDatabase(":memory:", dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("session and marking migration", () => {
  it("preserves populated 0001 answers and keeps accepting the chat write path", () => {
    const db = legacyDatabase();
    const log = new TutorLog(db);
    const learner = log.localLearner();
    const other = addLearner(db);
    log.addAnswer(learner, "Question", "First");
    log.addAnswer(other, "Question", "Second");
    const history = db.prepare("SELECT * FROM answers ORDER BY id").all();

    expect(migrate(db)).toContain(2);
    expect(migrate(db)).toEqual([]);
    const missing = {
      session_id: null,
      response_time_ms: null,
      marks: null,
      marking_confidence: null,
      guessing: null,
      feedback_time_ms: null,
    };
    expect(db.prepare("SELECT * FROM answers ORDER BY id").all()).toEqual(
      history.map((row) => ({ ...row, ...missing, event_position: null })),
    );
    expect(log.addAnswer(learner, "New", "Third")).toBe(true);
    expect(db.prepare("SELECT * FROM answers WHERE response = 'Third'").get()).toMatchObject(
      missing,
    );
    expect(log.answers(other)).toEqual([expect.objectContaining({ answer: "Second" })]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("rolls the whole upgrade back if 0001 contains a cross-learner link", () => {
    const db = legacyDatabase();
    const log = new TutorLog(db);
    const learner = log.localLearner();
    log.addAnswer(learner, "Question", "First");
    log.addAnswer(learner, "Another", "Second");
    db.prepare("UPDATE answers SET learner_id = ? WHERE response = 'Second'").run(addLearner(db));
    const history = db.prepare("SELECT * FROM answers ORDER BY id").all();
    const schema = db.prepare("SELECT name, sql FROM sqlite_schema ORDER BY name").all();

    expect(() => migrate(db)).toThrow(/0002_.*FOREIGN KEY/);
    expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([{ version: 1 }]);
    expect(db.prepare("SELECT * FROM answers ORDER BY id").all()).toEqual(history);
    expect(db.prepare("SELECT name, sql FROM sqlite_schema ORDER BY name").all()).toEqual(schema);
    expect(db.isTransaction).toBe(false);
    expect(() => db.exec("UPDATE answers SET question_id = 'missing'")).toThrow(/FOREIGN KEY/);
  });

  it("keeps the answer, rubric and marks when a migration rebuilds questions", () => {
    const db = legacyDatabase("0002_sessions_attempts_marks.sql");
    const dir = mkdtempSync(join(tmpdir(), "vanilla-rebuild-"));
    try {
      const { learner, store, input } = setup(db);
      store.addAttempt(learner, input);
      const tables = ["questions", "answers", "rubric_parts", "answer_part_marks"];
      const rows = () => tables.map((table) => db.prepare(`SELECT * FROM ${table}`).all());
      const before = rows();
      for (const records of before) expect(records).toHaveLength(1);

      writeFileSync(
        join(dir, "0003_rebuild_questions.sql"),
        `CREATE TABLE new_questions (
          id TEXT PRIMARY KEY,
          learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
          format TEXT NOT NULL,
          prompt TEXT NOT NULL,
          source TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        ) STRICT;
        INSERT INTO new_questions SELECT * FROM questions;
        DROP TABLE questions;
        ALTER TABLE new_questions RENAME TO questions;
        CREATE INDEX questions_learner_created ON questions (learner_id, created_at);
        CREATE UNIQUE INDEX questions_learner_id ON questions (learner_id, id);`,
      );

      expect(migrate(db, dir)).toEqual([3]);
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      // The check is also clean if DROP TABLE cascaded through every child.
      expect(rows()).toEqual(before);
      expect(() => db.exec("UPDATE answers SET question_id = 'missing'")).toThrow(/FOREIGN KEY/);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

const part = { itemId: "units", marks: 1, criteria: "Give the correct unit" };

function setup(db = openDatabase(":memory:")) {
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const store = new AttemptStore(db);
  const sessionId = store.startSession(learner);
  const questionId = log.addQuestion(learner, "Find the length.");
  const rubricPartId = store.addRubricPart(learner, questionId, part);
  const input = {
    sessionId,
    questionId,
    response: "2 cm",
    partMarks: [{ rubricPartId, score: 0 }],
  };
  return { db, log, learner, store, input };
}

describe("AttemptStore", () => {
  it("round-trips an open then closed session and distinct results for each item", () => {
    const { db, learner, store, input } = setup();
    const { sessionId, questionId } = input;
    expect(store.sessions(learner)).toEqual([
      { id: sessionId, startedAt: expect.stringMatching(/Z$/), endedAt: null },
    ]);
    const quantity = { itemId: "quantity", marks: 2, criteria: "Find the magnitude" };
    const quantityId = store.addRubricPart(learner, questionId, quantity);
    const unitId = input.partMarks[0]!.rubricPartId;
    expect(store.rubricParts(learner, questionId)).toEqual([
      { ...quantity, id: quantityId },
      { ...part, id: unitId },
    ]);

    const measurements = { responseTimeMs: 1250, marks: 2, markingConfidence: 0.8, guessing: true };
    const answerId = store.addAttempt(learner, {
      ...input,
      ...measurements,
      partMarks: [
        {
          rubricPartId: unitId,
          score: 0,
          markingConfidence: 0,
          misconception: "Wrong unit",
          feedback: "Use metres",
        },
        { rubricPartId: quantityId, score: 1, markingConfidence: 1 },
      ],
    });
    store.endSession(learner, sessionId);
    expect(store.sessions(learner)[0]?.endedAt).toMatch(/Z$/);
    expect(store.attempts(learner)).toEqual([
      {
        id: answerId,
        sessionId,
        questionId,
        response: input.response,
        createdAt: expect.stringMatching(/Z$/),
        ...measurements,
      },
    ]);
    expect(store.partMarks(learner, answerId)).toEqual([
      {
        id: expect.any(String),
        itemId: "quantity",
        rubricPartId: quantityId,
        score: 1,
        markingConfidence: 1,
        feedback: null,
        misconception: null,
      },
      {
        id: expect.any(String),
        itemId: "units",
        rubricPartId: unitId,
        score: 0,
        markingConfidence: 0,
        feedback: "Use metres",
        misconception: "Wrong unit",
      },
    ]);

    for (const table of ["sessions", "answers", "rubric_parts", "answer_part_marks"]) {
      expect(db.prepare("SELECT strict FROM pragma_table_list WHERE name = ?").get(table)).toEqual({
        strict: 1,
      });
      for (const row of db.prepare(`SELECT * FROM ${table}`).all()) {
        expect(row.id).toMatch(
          /^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
        );
        expect(row.learner_id).toBe(learner);
        expect(row.created_at).toMatch(/Z$/);
        expect(row.updated_at).toMatch(/Z$/);
      }
    }
  });

  it("records identical responses as separate attempts and distinguishes zero from missing", () => {
    const { learner, store, input } = setup();
    const first = store.addAttempt(learner, input);
    const zeros = { responseTimeMs: 0, marks: 0, markingConfidence: 0, guessing: false };
    const next = store.addAttempt(learner, { ...input, ...zeros });
    expect(first).not.toBe(next);
    const attempts = store.attempts(learner);
    expect(attempts).toHaveLength(2);
    expect(attempts.find((a) => a.id === first)).toMatchObject({
      responseTimeMs: null,
      marks: null,
      markingConfidence: null,
      guessing: null,
    });
    expect(attempts.find((a) => a.id === next)).toMatchObject(zeros);
    const initialMarks = store.partMarks(learner, first);
    const laterMarks = store.partMarks(learner, next);
    expect(initialMarks).toHaveLength(1);
    expect(laterMarks).toHaveLength(1);
    expect(initialMarks[0]!.id).not.toBe(laterMarks[0]!.id);
  });

  it("rejects foreign links and keeps reads and session changes local to one learner", () => {
    const { db, log, learner, store, input } = setup();
    const other = addLearner(db);
    const otherQuestion = log.addQuestion(other, "Another question");
    const otherSession = store.startSession(other);
    const otherPart = store.addRubricPart(other, otherQuestion, part);
    const answer = store.addAttempt(learner, input);

    expect(() =>
      store.addAttempt(learner, { ...input, questionId: otherQuestion, partMarks: [] }),
    ).toThrow(/FOREIGN KEY/);
    expect(() => store.addAttempt(learner, { ...input, sessionId: otherSession })).toThrow(
      /FOREIGN KEY/,
    );
    expect(() => store.addRubricPart(learner, otherQuestion, part)).toThrow(/FOREIGN KEY/);
    expect(() =>
      store.addAttempt(learner, {
        ...input,
        partMarks: [{ rubricPartId: otherPart, score: 1 }],
      }),
    ).toThrow(/FOREIGN KEY/);
    expect(() => store.endSession(other, input.sessionId)).toThrow(/open session/);
    expect(store.sessions(other)).toMatchObject([{ id: otherSession }]);
    expect(store.sessions(learner)).toMatchObject([{ id: input.sessionId, endedAt: null }]);
    expect(store.attempts(other)).toEqual([]);
    expect(store.rubricParts(other, input.questionId)).toEqual([]);
    expect(store.partMarks(other, answer)).toEqual([]);
    expect(store.attempts(learner)).toHaveLength(1);
  });

  it("rejects duplicate items, repeated parts and parts from a different question atomically", () => {
    const { db, log, learner, store, input } = setup();
    const other = log.addQuestion(learner, "Find the width.");
    const otherPart = store.addRubricPart(learner, other, part);
    expect(() => store.addRubricPart(learner, input.questionId, part)).toThrow(/UNIQUE/);

    db.exec("BEGIN");
    const saved = store.addAttempt(learner, input);
    for (const rubricPartId of [otherPart, input.partMarks[0]!.rubricPartId, uuidv7()]) {
      expect(() =>
        store.addAttempt(learner, {
          ...input,
          partMarks: [...input.partMarks, { rubricPartId, score: 1 }],
        }),
      ).toThrow(/FOREIGN KEY|UNIQUE/);
    }
    db.exec("COMMIT");
    expect(store.attempts(learner)).toMatchObject([{ id: saved }]);
    expect(db.prepare("SELECT answer_id FROM answer_part_marks").all()).toEqual([
      { answer_id: saved },
    ]);
  });

  it("rejects invalid observations instead of silently turning NaN into null", () => {
    const { learner, store, input } = setup();
    for (const change of [
      { marks: NaN },
      { responseTimeMs: -1 },
      { markingConfidence: 2 },
      { partMarks: [{ rubricPartId: input.partMarks[0]!.rubricPartId, score: -1 }] },
    ]) {
      expect(() => store.addAttempt(learner, { ...input, ...change })).toThrow();
    }
    expect(store.attempts(learner)).toEqual([]);
  });

  it("cascades learner deletion through every new table, retaining another learner's rows", () => {
    const { db, log, learner, store, input } = setup();
    store.addAttempt(learner, input);
    const other = addLearner(db);
    const questionId = log.addQuestion(other, "Find the width.");
    const rubricPartId = store.addRubricPart(other, questionId, part);
    store.addAttempt(other, {
      questionId,
      sessionId: store.startSession(other),
      response: "3 m",
      partMarks: [{ rubricPartId, score: 1 }],
    });
    log.deleteLearner(learner);
    for (const table of ["sessions", "questions", "answers", "rubric_parts", "answer_part_marks"]) {
      expect(db.prepare(`SELECT learner_id FROM ${table}`).all()).toEqual([{ learner_id: other }]);
    }
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });
});

describe("a picked distractor's misconception (ADR-0042)", () => {
  const spec = {
    version: 1,
    format: "multiple-choice",
    answerType: "single-choice",
    prompt: "What is the area of a square of side 3 m?",
    itemIds: ["area"],
    rubric: [{ itemId: "area", marks: 1, criteria: "Multiply the side lengths" }],
    options: ["3 m²", "6 m²", "9 m²"],
    correctOption: 2,
    misconceptions: ["Gave the side length", null, null],
  } satisfies QuestionSpec;

  function answer(selected: number) {
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    const store = new AttemptStore(db);
    const questionId = store.addGeneratedQuestion(learner, { spec, difficulty: 0 });
    const [rubricPart] = store.rubricParts(learner, questionId);
    // The marker's parts name items. The store links each mark to its rubric part.
    const { itemId: _, ...mark } = markChoice(spec, selected).parts[0]!;
    const answerId = store.addAttempt(learner, {
      sessionId: store.startSession(learner),
      questionId,
      response: spec.options[selected]!,
      partMarks: [{ ...mark, rubricPartId: rubricPart!.id }],
    });
    const stored = store.partMarks(learner, answerId).map((part) => part.misconception);
    db.close();
    return stored;
  }

  it("stores the label of a picked distractor with the attempt", () => {
    expect(answer(0)).toEqual(["Gave the side length"]);
  });

  it("stores none for an unlabelled distractor or the correct option", () => {
    expect(answer(1)).toEqual([null]);
    expect(answer(2)).toEqual([null]);
  });
});
