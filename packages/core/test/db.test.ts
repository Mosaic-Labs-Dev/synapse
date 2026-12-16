import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate, openDatabase, TutorLog, uuidv7 } from "../src/index.js";
import { DatabaseSync } from "node:sqlite";

describe("uuidv7", () => {
  it("is a version 7 UUID that sorts by time", () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
});

describe("migrations", () => {
  it("applies numbered files once, in order", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-migrations-"));
    try {
      writeFileSync(join(dir, "0002_second.sql"), "CREATE TABLE b (id TEXT PRIMARY KEY) STRICT;");
      writeFileSync(join(dir, "0001_first.sql"), "CREATE TABLE a (id TEXT PRIMARY KEY) STRICT;");
      const db = new DatabaseSync(":memory:");
      expect(migrate(db, dir)).toEqual([1, 2]);
      expect(migrate(db, dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens a private temporary store for an empty path", () => {
    const db = openDatabase("");
    try {
      expect(db.prepare("PRAGMA database_list").get()).toMatchObject({ name: "main", file: "" });
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
      const log = new TutorLog(db);
      const learner = log.localLearner();
      log.addNote(learner, "Temporary");
      expect(log.notes(learner)).toHaveLength(1);
    } finally {
      db.close();
    }
    const next = openDatabase("");
    try {
      expect(next.prepare("SELECT * FROM notes").all()).toEqual([]);
    } finally {
      next.close();
    }
  });

  it("checks each file even if the caller started with foreign keys off", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-migrations-"));
    const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false });
    try {
      writeFileSync(
        join(dir, "0001_parent.sql"),
        "CREATE TABLE parent (id TEXT PRIMARY KEY) STRICT;",
      );
      writeFileSync(
        join(dir, "0002_orphan.sql"),
        "CREATE TABLE child (p TEXT REFERENCES parent(id)) STRICT; INSERT INTO child VALUES ('a');",
      );
      writeFileSync(join(dir, "0003_later.sql"), "INSERT INTO parent VALUES ('a');");

      expect(() => migrate(db, dir)).toThrow(/0002_orphan.*FOREIGN KEY/);
      expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([{ version: 1 }]);
      expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'child'").all()).toEqual([]);
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 0 });
      expect(db.isTransaction).toBe(false);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects an existing transaction before touching the ledger or caller's work", () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec("BEGIN; CREATE TABLE pending (id TEXT PRIMARY KEY) STRICT;");
      expect(() => migrate(db)).toThrow(/transaction/);
      expect(db.isTransaction).toBe(true);
      expect(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all()).toEqual([
        { name: "pending" },
      ]);
      db.exec("ROLLBACK");
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    } finally {
      db.close();
    }
  });

  it("restores enforcement and reports the failed file when SQLite rolls it back", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-migrations-"));
    const db = new DatabaseSync(":memory:");
    try {
      writeFileSync(
        join(dir, "0001_duplicate.sql"),
        `CREATE TABLE parent (id TEXT PRIMARY KEY) STRICT;
         INSERT OR ROLLBACK INTO parent VALUES ('a'), ('a');`,
      );
      expect(() => migrate(db, dir)).toThrow(/0001_duplicate.*UNIQUE/);
      expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([]);
      expect(db.isTransaction).toBe(false);
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens the real store with its tables", () => {
    const db = openDatabase(":memory:");
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
        name: string;
      }[]
    ).map((t) => t.name);
    expect(tables).toEqual(
      expect.arrayContaining(["answers", "learners", "notes", "questions", "schema_migrations"]),
    );
  });
});

describe("TutorLog", () => {
  it("keeps one local learner, with UTC times on every row", () => {
    const log = new TutorLog(openDatabase(":memory:"));
    const learner = log.localLearner();
    expect(log.localLearner()).toBe(learner);
    log.addQuestion(learner, "Q1");
    log.addAnswer(learner, "Q1", "A1");
    log.addNote(learner, "N1");
    expect(log.answers(learner)[0]).toMatchObject({ question: "Q1", answer: "A1" });
    expect(log.answers(learner)[0]!.at).toMatch(/Z$/);
    expect(log.notes(learner)[0]!.at).toMatch(/Z$/);
  });

  it("doesn't save the same answer to the same question twice in a row", () => {
    const log = new TutorLog(openDatabase(":memory:"));
    const learner = log.localLearner();
    expect(log.addAnswer(learner, "Q1", "A1")).toBe(true);
    expect(log.addAnswer(learner, "Q1", "A1")).toBe(false);
    expect(log.addAnswer(learner, "Q1", "A2")).toBe(true);
  });

  it("deletes everything about a learner", () => {
    const log = new TutorLog(openDatabase(":memory:"));
    const learner = log.localLearner();
    log.addAnswer(learner, "Q1", "A1");
    log.addNote(learner, "N1");
    log.deleteLearner(learner);
    expect(log.answers(learner)).toEqual([]);
    expect(log.notes(learner)).toEqual([]);
  });
});
