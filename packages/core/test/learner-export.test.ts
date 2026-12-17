import { copyFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import {
  AccessKeys,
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
  it("reads a single snapshot across commits from another connection", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-snapshot-"));
    const path = join(dir, "store.db");
    const db = openDatabase(path);
    const writer = openDatabase(path);
    try {
      const learner = addLearner(db);
      new TutorLog(db).addNote(learner, "before");
      const prepare = db.prepare.bind(db);
      let wrote = false;
      vi.spyOn(db, "prepare").mockImplementation((sql) => {
        // Commit an answer and note together between the two table reads.
        if (!wrote && /SELECT \* FROM "notes"/.test(sql)) {
          writer.exec("BEGIN");
          const log = new TutorLog(writer);
          log.addAnswer(learner, "Question", "after");
          log.addNote(learner, "after");
          writer.exec("COMMIT");
          wrote = true;
        }
        return prepare(sql);
      });
      const { tables } = exportLearner(db, learner);
      expect(wrote).toBe(true);
      expect(tables.answers).toHaveLength(0);
      expect(tables.notes?.map((row) => row.body)).toEqual(["before"]);
      expect(new TutorLog(db).notes(learner)).toHaveLength(2);
      expect(db.isTransaction).toBe(false);
      expect(() => exportLearner(db, uuidv7())).toThrow(/No learner/);
      expect(db.isTransaction).toBe(false);
    } finally {
      vi.restoreAllMocks();
      writer.close();
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects an omitted table before writing any learner rows", () => {
    const source = openDatabase(":memory:");
    const target = openDatabase(":memory:");
    const id = addLearner(source);
    const file = exportLearner(source, id);
    delete file.tables.notes;
    expect(() => importLearner(target, file)).toThrow(/missing.*notes/i);
    expect(target.prepare("SELECT * FROM learners").all()).toEqual([]);
    expect(target.isTransaction).toBe(false);
    source.close();
    target.close();
  });

  it("lets the local app select either imported learner without relying on ID order", () => {
    const source = openDatabase(":memory:");
    const target = openDatabase(":memory:");
    try {
      const log = new TutorLog(target);
      const resident = log.localLearner();
      log.addNote(resident, "resident");
      const imports = [addLearner(source), addLearner(source)].sort();
      for (const id of imports.toReversed()) {
        new TutorLog(source).addNote(id, "imported " + id);
        expect(importLearner(target, exportLearner(source, id))).toBe(id);
      }
      expect(() => log.localLearner()).toThrow(/SYNAPSE_LOCAL_LEARNER_ID/);
      for (const id of [resident, ...imports]) {
        vi.stubEnv("SYNAPSE_LOCAL_LEARNER_ID", id);
        const selected = new TutorLog(target).localLearner();
        expect(selected).toBe(id);
        expect(log.notes(selected).map((row) => row.note)).toEqual([
          id === resident ? "resident" : "imported " + id,
        ]);
      }
      vi.stubEnv("SYNAPSE_LOCAL_LEARNER_ID", uuidv7());
      expect(() => log.localLearner()).toThrow(/SYNAPSE_LOCAL_LEARNER_ID/);
    } finally {
      vi.unstubAllEnvs();
      target.close();
      source.close();
    }
  });

  it("rejects a damaged key row instead of restoring a revoked credential", () => {
    const source = openDatabase(":memory:");
    const target = openDatabase(":memory:");
    const keys = new AccessKeys(source);
    const remote = keys.issue();
    keys.revoke(remote.key);
    const file = exportLearner(source, remote.learnerId);
    delete file.tables.access_keys![0]!.revoked_at;
    expect(() => importLearner(target, file)).toThrow(/Missing columns in access_keys/);
    expect(new AccessKeys(target).learnerFor(remote.key)).toBeUndefined();
    expect(target.prepare("SELECT * FROM learners").all()).toEqual([]);
    source.close();
    target.close();
  });

  it("keeps an imported key holder out of local selection, even after revocation", () => {
    const source = openDatabase(":memory:");
    const target = openDatabase(":memory:");
    try {
      const keys = new AccessKeys(source);
      const remote = keys.issue();
      const log = new TutorLog(target);
      const local = log.localLearner();
      importLearner(target, exportLearner(source, remote.learnerId));
      expect(log.localLearner()).toBe(local);
      const restored = new AccessKeys(target);
      expect(restored.learnerFor(remote.key)).toBe(remote.learnerId);
      vi.stubEnv("SYNAPSE_LOCAL_LEARNER_ID", remote.learnerId);
      expect(() => log.localLearner()).toThrow(/SYNAPSE_LOCAL_LEARNER_ID/);
      expect(restored.revoke(remote.key)).toBe(true);
      expect(() => log.localLearner()).toThrow(/SYNAPSE_LOCAL_LEARNER_ID/);
    } finally {
      vi.unstubAllEnvs();
      target.close();
      source.close();
    }
  });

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
