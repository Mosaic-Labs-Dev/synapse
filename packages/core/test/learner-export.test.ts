import { copyFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  AttemptStore,
  exportLearner,
  exportLearnerFile,
  importLearner,
  importLearnerFile,
  LearnerExport,
  MapStore,
  MIGRATIONS_DIR,
  openDatabase,
  SchemaMismatchError,
  TutorLog,
  utcNow,
  uuidv7,
  type MapData,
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

const course: MapData = {
  files: [{ fileName: "notes", kind: "lecture", number: null, year: null }],
  syllabus: {
    courseTitle: "Sample",
    source: "inferred",
    academicYear: null,
    examFormat: null,
    fileName: null,
    topics: [{ id: "first", title: "First", summary: "", lectures: ["notes"] }],
  },
  map: {
    items: [
      { id: "a", label: "First", topicId: "first", source: { fileName: "notes", pages: [1] } },
      { id: "b", label: "Second" },
    ],
    edges: [{ from: "a", to: "b", source: "stated", confidence: 1, ambiguous: false }],
    learnTogether: [{ itemIds: ["b", "a"] }],
  },
  merges: [],
  linkLog: ["checked"],
  papers: [],
};

// Puts rows for the learner in the tutor log, attempt and map tables.
async function populate(db: DatabaseSync, learner: string, response: string) {
  const log = new TutorLog(db);
  log.addAnswer(learner, "What is a square?", response);
  log.addNote(learner, `note for ${response}`, "a");
  const attempts = new AttemptStore(db);
  const sessionId = attempts.startSession(learner);
  const questionId = log.addQuestion(learner, "Give the perimeter.");
  const part = attempts.addRubricPart(learner, questionId, {
    itemId: "a",
    marks: 2,
    criteria: "4s",
  });
  attempts.addAttempt(learner, {
    sessionId,
    questionId,
    response,
    partMarks: [{ rubricPartId: part, score: 0.5, feedback: "Half" }],
  });
  await new MapStore(db, learner).save(course);
}

function rowsFor(db: DatabaseSync, learner: string) {
  return exportLearner(db, learner).tables;
}

describe("learner export and import", () => {
  it("round-trips every table and leaves other learners out", async () => {
    const source = openDatabase(":memory:");
    const learner = addLearner(source);
    const other = addLearner(source);
    await populate(source, learner, "mine");
    await populate(source, other, "theirs");

    const exported = exportLearner(source, learner);
    const text = JSON.stringify(exported);
    expect(text).not.toContain(other);
    expect(text).not.toContain("theirs");
    for (const [table, rows] of Object.entries(exported.tables)) {
      if (table === "learners") expect(rows).toHaveLength(1);
      else for (const row of rows) expect(row.learner_id).toBe(learner);
    }
    // Every table this test filled is in the file with at least one row.
    const filled = Object.entries(exported.tables).filter(([, rows]) => rows.length > 0);
    expect(filled.map(([table]) => table)).toEqual(
      expect.arrayContaining([
        "answers",
        "notes",
        "sessions",
        "answer_part_marks",
        "items",
        "item_links",
      ]),
    );

    const target = openDatabase(":memory:");
    importLearner(target, JSON.parse(text));
    expect(rowsFor(target, learner)).toEqual(exported.tables);
    expect(new MapStore(target, learner).read()).toEqual(new MapStore(source, learner).read());
    expect(new AttemptStore(target).attempts(learner)).toEqual(
      new AttemptStore(source).attempts(learner),
    );
    expect(target.prepare("SELECT count(*) AS n FROM learners").get()).toEqual({ n: 1 });
  });

  it("adds an exported learner next to the target store's own learners", async () => {
    const source = openDatabase(":memory:");
    const learner = addLearner(source);
    await populate(source, learner, "mine");
    const target = openDatabase(":memory:");
    const resident = addLearner(target);
    await populate(target, resident, "resident");
    const before = rowsFor(target, resident);

    importLearner(target, exportLearner(source, learner));
    expect(rowsFor(target, resident)).toEqual(before);
    expect(rowsFor(target, learner)).toEqual(rowsFor(source, learner));
  });

  it("refuses a learner who is already in the store", async () => {
    const db = openDatabase(":memory:");
    const learner = addLearner(db);
    await populate(db, learner, "mine");
    expect(() => importLearner(db, exportLearner(db, learner))).toThrow(/already in this store/);
  });

  it("refuses an export from another schema", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-export-"));
    let older: DatabaseSync;
    try {
      copyFileSync(
        join(MIGRATIONS_DIR, "0001_learners_questions_answers_notes.sql"),
        join(dir, "0001_learners_questions_answers_notes.sql"),
      );
      older = openDatabase(":memory:", dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const learner = addLearner(older);
    const file = exportLearner(older, learner);
    expect(() => importLearner(openDatabase(":memory:"), file)).toThrow(SchemaMismatchError);
  });

  it("writes nothing when any row is rejected", async () => {
    const source = openDatabase(":memory:");
    const learner = addLearner(source);
    await populate(source, learner, "mine");
    const target = openDatabase(":memory:");
    const fresh = () =>
      LearnerExport.parse(JSON.parse(JSON.stringify(exportLearner(source, learner))));

    const foreign = fresh();
    foreign.tables.notes![0]!.learner_id = uuidv7();
    expect(() => importLearner(target, foreign)).toThrow(/another learner/);

    const orphan = fresh();
    orphan.tables.answers![0]!.question_id = uuidv7();
    expect(() => importLearner(target, orphan)).toThrow(/FOREIGN KEY/);

    const column = fresh();
    column.tables.notes![0]!.extra = "x";
    expect(() => importLearner(target, column)).toThrow(/Unknown columns in notes: extra/);

    const table = fresh();
    table.tables.secrets = [];
    expect(() => importLearner(target, table)).toThrow(/Unknown tables in the export: secrets/);

    const noLearner = fresh();
    noLearner.tables.learners = [];
    expect(() => importLearner(target, noLearner)).toThrow(/its own learner row/);

    expect(() => importLearner(target, { ...fresh(), format: "other" })).toThrow();
    expect(target.prepare("SELECT count(*) AS n FROM learners").get()).toEqual({ n: 0 });
    expect(target.prepare("SELECT count(*) AS n FROM answers").get()).toEqual({ n: 0 });
    expect(target.isTransaction).toBe(false);
  });

  it("refuses to export a learner the store does not have", () => {
    expect(() => exportLearner(openDatabase(":memory:"), uuidv7())).toThrow(/No learner/);
  });

  it("round-trips through a file that only its owner can read and never overwrites one", async () => {
    const source = openDatabase(":memory:");
    const learner = addLearner(source);
    await populate(source, learner, "mine");
    const dir = mkdtempSync(join(tmpdir(), "synapse-export-"));
    try {
      const path = join(dir, "export.json");
      exportLearnerFile(source, learner, path);
      if (process.platform !== "win32") expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(() => exportLearnerFile(source, learner, path)).toThrow(/EEXIST/);
      const target = openDatabase(":memory:");
      importLearnerFile(target, path);
      expect(rowsFor(target, learner)).toEqual(rowsFor(source, learner));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
