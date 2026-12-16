import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AttemptStore,
  emptyLearnerRecord,
  LearnerStore,
  MIGRATIONS_DIR,
  migrate,
  openDatabase,
  TutorLog,
  utcNow,
  uuidv7,
} from "../src/index.js";

const state = { stability: 2, difficulty: 4, lastReview: null, due: "2026-03-16T00:00:00Z" };

describe("SQLite learner record", () => {
  it("adds the model to a populated 0002 database without changing the learner or their attempts", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-upgrade-"));
    try {
      for (const file of [
        "0001_learners_questions_answers_notes.sql",
        "0002_sessions_attempts_marks.sql",
      ]) {
        copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
      }
      const db = openDatabase(":memory:", dir);
      const log = new TutorLog(db);
      const id = log.localLearner();
      const attempts = new AttemptStore(db);
      attempts.addAttempt(id, {
        questionId: log.addQuestion(id, "Find the length."),
        sessionId: attempts.startSession(id),
        response: "3 m",
        responseTimeMs: 1200,
      });
      const history = attempts.attempts(id);
      expect(migrate(db)).toContain(3);
      expect(migrate(db)).toEqual([]);
      expect(log.localLearner()).toBe(id);
      expect(new LearnerStore(db).read(id)).toEqual(emptyLearnerRecord(id));
      expect(attempts.attempts(id)).toEqual(history);
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("retains item IDs that also name JavaScript object properties", () => {
    const db = openDatabase(":memory:");
    const learner = new TutorLog(db).localLearner();
    const store = new LearnerStore(db);
    const ability = { mean: 0, uncertainty: 1 };
    store.setAbility(learner, "__proto__", ability);
    store.setFsrs(learner, "__proto__", state);
    const record = store.read(learner)!;
    expect(Object.entries(record.abilities)).toEqual([["__proto__", ability]]);
    expect(Object.entries(record.fsrs)).toEqual([["__proto__", state]]);
    db.close();
  });

  it("updates one item or override source without replacing any other state", () => {
    const db = openDatabase(":memory:");
    const log = new TutorLog(db);
    const id = log.localLearner();
    const store = new LearnerStore(db);
    const other = uuidv7();
    expect(store.read(other)).toBeNull();
    expect(() => store.setFsrs(other, "length", state)).toThrow(/FOREIGN KEY/);
    const now = utcNow();
    db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
      other,
      now,
      now,
    );
    expect(() => log.localLearner()).toThrow(/ambiguous/i);
    const ability = { mean: -1, uncertainty: 0.8 };
    store.setAbility(other, "length", ability);
    store.setAbility(id, "length", ability);
    store.setAbility(id, "area", ability);
    store.setAbility(id, "length", { ...ability, mean: 0 });
    store.setExamDate(id, "2026-05-01");
    store.setFsrs(id, "length", state);
    const reviewed = { ...state, stability: 5, lastReview: "2026-03-12T00:00:00Z" };
    store.setFsrs(id, "length", reviewed);
    const learned = { value: 0.5, setAt: now };
    const manual = { value: 0, note: "", setAt: now };
    store.setOverride(id, "B1", "learned", learned);
    store.setOverride(id, "B1", "manual", { ...manual, value: 1, note: "Initial" });
    store.setOverride(id, "B1", "manual", manual);
    expect(() => store.setExamDate(id, "2026-02-31")).toThrow();
    expect(() => store.setAbility(id, "length", { ...ability, uncertainty: -1 })).toThrow();
    expect(() => store.setFsrs(id, "length", { ...state, difficulty: 0 })).toThrow();
    expect(() => store.setOverride(id, "B1", "manual", { ...manual, value: Infinity })).toThrow();
    expect(store.read(id)).toEqual({
      studentId: id,
      examDate: "2026-05-01",
      abilities: { length: { ...ability, mean: 0 }, area: ability },
      fsrs: { length: reviewed },
      tunableOverrides: { B1: { learned, manual } },
    });
    const isolated = { ...emptyLearnerRecord(other), abilities: { length: ability } };
    expect(store.read(other)).toEqual(isolated);
    log.deleteLearner(id);
    expect(store.read(id)).toBeNull();
    expect(store.read(other)).toEqual(isolated);
    for (const table of ["item_abilities", "fsrs_states", "tunable_overrides"]) {
      expect(db.prepare(`SELECT * FROM ${table} WHERE learner_id = ?`).all(id)).toEqual([]);
    }
    db.close();
  });
});
