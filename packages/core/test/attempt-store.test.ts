import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, migrate, openDatabase, TutorLog, utcNow, uuidv7 } from "../src/index.js";

function addLearner(db: DatabaseSync) {
  const id = uuidv7();
  const now = utcNow();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(id, now, now);
  return id;
}

// Exercise the real 0001 schema, version ledger and chat inserts before upgrading.
function legacyDatabase() {
  const dir = mkdtempSync(join(tmpdir(), "synapse-0001-"));
  try {
    const file = "0001_learners_questions_answers_notes.sql";
    copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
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
    };
    expect(db.prepare("SELECT * FROM answers ORDER BY id").all()).toEqual(
      history.map((row) => ({ ...row, ...missing })),
    );
    expect(log.addAnswer(learner, "New", "Third")).toBe(true);
    expect(db.prepare("SELECT * FROM answers WHERE response = 'Third'").get()).toMatchObject(missing);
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
  });
});
