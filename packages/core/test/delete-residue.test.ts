import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { migrate, MIGRATIONS_DIR, openDatabase, TutorLog } from "../src/index.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

/** How often the marker appears in the database file and its write-ahead log. */
function occurrences(path: string, marker: string) {
  let total = 0;
  for (const file of [path, `${path}-wal`]) {
    if (!existsSync(file)) continue;
    total += readFileSync(file).toString("latin1").split(marker).length - 1;
  }
  return total;
}

function fill(log: TutorLog, learner: string, marker: string) {
  for (let i = 0; i < 50; i++) {
    log.addAnswer(learner, `Question ${marker} ${i}`, `Answer ${marker} ${i}`);
    log.addNote(learner, `Note ${marker} ${i}`);
  }
}

describe("deleting a learner leaves none of their text in the file (#252)", () => {
  it("on a fresh file, before and after closing, and keeps other learners", () => {
    const path = join(tempDir("synapse-delete-"), "store.db");
    const db = openDatabase(path);
    const log = new TutorLog(db);
    const gone = log.localLearner();
    const kept = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
      kept,
      now,
      now,
    );
    fill(log, gone, "GONE-MARKER");
    fill(log, kept, "KEPT-MARKER");
    expect(occurrences(path, "GONE-MARKER")).toBeGreaterThan(0);

    log.deleteLearner(gone);
    expect(occurrences(path, "GONE-MARKER")).toBe(0);
    expect(log.notes(kept)).toHaveLength(50);
    db.close();
    expect(occurrences(path, "GONE-MARKER")).toBe(0);
    expect(occurrences(path, "KEPT-MARKER")).toBeGreaterThan(0);
  });

  it("on a file upgraded from the first schema, whose migration dropped a table", () => {
    const dir = tempDir("synapse-upgrade-");
    // Start at migration 0001 only, as an older install would have.
    const legacy = tempDir("synapse-0001-");
    copyFileSync(
      join(MIGRATIONS_DIR, "0001_learners_questions_answers_notes.sql"),
      join(legacy, "0001_learners_questions_answers_notes.sql"),
    );
    const path = join(dir, "store.db");
    let db = openDatabase(path, legacy);
    let log = new TutorLog(db);
    const learner = log.localLearner();
    fill(log, learner, "OLD-MARKER");
    // Reproduce an upgrade performed before secure deletion was enabled.
    db.exec("PRAGMA secure_delete = OFF");
    migrate(db);
    db.close();

    // Upgrading copies answers into a new table and drops the old one.
    db = openDatabase(path);
    log = new TutorLog(db);
    expect(occurrences(path, "OLD-MARKER")).toBeGreaterThan(0);
    log.deleteLearner(learner);
    db.close();
    expect(occurrences(path, "OLD-MARKER")).toBe(0);
  });

  it("refuses to run inside a transaction", () => {
    const db = openDatabase(":memory:");
    const log = new TutorLog(db);
    const learner = log.localLearner();
    db.exec("BEGIN");
    expect(() => log.deleteLearner(learner)).toThrow(/transaction/);
    db.exec("ROLLBACK");
  });
});

it("reports a blocked checkpoint and clears the log on retry", () => {
  const path = join(tempDir("synapse-delete-"), "store.db");
  const db = openDatabase(path);
  const reader = openDatabase(path);
  try {
    db.exec("PRAGMA busy_timeout=0");
    const log = new TutorLog(db);
    const id = log.localLearner();
    log.addNote(id, "WAITING-MARKER");
    reader.exec("BEGIN; SELECT * FROM notes");
    expect(() => log.deleteLearner(id)).toThrow(/checkpoint/i);
    expect(log.notes(id)).toHaveLength(0);
    expect(occurrences(path, "WAITING-MARKER")).toBeGreaterThan(0);
    reader.exec("ROLLBACK");
    log.deleteLearner(id);
    expect(occurrences(path, "WAITING-MARKER")).toBe(0);
  } finally {
    reader.close();
    db.close();
  }
});

it("reports a failed clean-up after the rows are deleted, and cleans up on retry (#601)", () => {
  const path = join(tempDir("synapse-delete-"), "store.db");
  const db = openDatabase(path);
  try {
    const log = new TutorLog(db);
    const id = log.localLearner();
    log.addNote(id, "VACUUM-MARKER");
    // A statement still in progress on the same connection makes VACUUM fail.
    const pending = db.prepare("SELECT 1 UNION ALL SELECT 2").iterate();
    pending.next();
    const error = (() => {
      try {
        log.deleteLearner(id);
      } catch (e) {
        return e as Error;
      }
    })();
    expect(error?.message).toMatch(/deleted but the file was not cleaned/);
    expect(error?.cause).toBeInstanceOf(Error);
    pending.return?.();
    expect(log.notes(id)).toHaveLength(0);
    log.deleteLearner(id);
    expect(occurrences(path, "VACUUM-MARKER")).toBe(0);
  } finally {
    db.close();
  }
});
