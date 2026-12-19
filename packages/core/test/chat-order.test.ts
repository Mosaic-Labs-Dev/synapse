import { fork } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttemptStore, MIGRATIONS_DIR, migrate, openDatabase, TutorLog } from "../src/index.js";
import * as ids from "../src/db/ids.js";

function learner(db: DatabaseSync) {
  const id = ids.uuidv7();
  db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
    id,
    ids.utcNow(),
    ids.utcNow(),
  );
  return id;
}

function answerLinks(db: DatabaseSync, learnerId: string) {
  return db
    .prepare("SELECT question_id AS id FROM answers WHERE learner_id = ? ORDER BY event_position")
    .all(learnerId)
    .map((row) => row.id);
}

describe("chat insert order (ADR-0089)", () => {
  let dir: string;
  const connections: DatabaseSync[] = [];
  function open(file = ":memory:", migrations?: string) {
    const db = openDatabase(file, migrations);
    connections.push(db);
    return db;
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "synapse-chat-"));
    // The same millisecond with reverse-sorted UUIDv7 random bits, deterministically.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2023-11-14T22:13:20.000Z"));
    let suffix = 0xffffffffffff;
    vi.spyOn(ids, "uuidv7").mockImplementation(
      () => "018bcfe5-6800-7000-8000-" + (suffix--).toString(16).padStart(12, "0"),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    for (const db of connections.splice(0)) if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("uses the latest question for previous answers, prompt matches and retries", () => {
    const db = open();
    const log = new TutorLog(db);
    const id = log.localLearner();
    const first = log.addQuestion(id, "First");
    const second = log.addQuestion(id, "Second");
    expect(second < first).toBe(true);
    expect(log.lastQuestion(id)?.id).toBe(second);
    expect(log.addAnswer(id, "First", "One")).toBe(true);
    expect(log.addAnswer(id, "Second", "Two")).toBe(true);
    expect(log.addAnswer(id, "Second", "Two")).toBe(false);

    const prompt = "Pick\n1. A\n2. B";
    const text = log.addQuestion(id, prompt);
    log.addQuestion(id, prompt, "multiple-choice");
    const choice = log.addQuestion(id, prompt, "multiple-choice");
    expect(log.addAnswer(id, "Pick", "A")).toBe(true);
    expect(log.addAnswer(id, prompt, "A")).toBe(false);
    expect(log.addAnswer(id, prompt, "A", "free-text")).toBe(true);
    expect(log.addAnswer(id, prompt, "A", "multiple-choice")).toBe(true);
    expect(answerLinks(db, id)).toEqual([first, second, choice, text, choice]);
    expect(log.answers(id).map((a) => a.answer)).toEqual(["One", "Two", "A", "A", "A"]);
  });

  it("keeps mixed attempts, notes and latest prompts in order across connections and reopening", () => {
    const file = join(dir, "chat.db");
    const first = open(file);
    const second = open(file);
    const a = new TutorLog(first);
    const b = new TutorLog(second);
    const id = learner(first);
    const other = learner(first);
    a.addQuestion(id, "First");
    a.addAnswer(id, "First", "12");
    a.addNote(id, "First note");
    const questionId = b.addQuestion(id, "Second");
    const store = new AttemptStore(second);
    const input = { questionId, sessionId: store.startSession(id), response: "13" };
    const one = store.addAttempt(id, input);
    const two = new AttemptStore(first).addAttempt(id, input);
    b.addNote(id, "Second note");
    b.addAnswer(other, "Private", "Other");
    a.addNote(other, "Private");
    first.close();
    second.close();

    const db = open(file);
    const log = new TutorLog(db);
    // The second question now has a study attempt, so plain chat skips it (ADR-0135).
    expect(log.lastQuestion(id, { includeMarked: true })?.id).toBe(questionId);
    expect(log.lastQuestion(id)?.prompt).toBe("First");
    expect(log.notes(id).map((n) => n.note)).toEqual(["First note", "Second note"]);
    expect(log.notes(other).map((n) => n.note)).toEqual(["Private"]);
    expect(log.answers(id).map((a) => a.answer)).toEqual(["12", "13", "13"]);
    expect(log.answers(other).map((a) => a.answer)).toEqual(["Other"]);
    const attempts = new AttemptStore(db).attempts(id);
    expect(attempts.slice(1).map((a) => a.id)).toEqual([one, two]);
    expect(attempts.map((a) => a.responseTimeMs)).toEqual([null, null, null]);
    expect(log.addAnswer(id, "Second", "14")).toBe(true);
    expect(log.addAnswer(id, "Second", "14")).toBe(false);
    expect(log.answers(id).at(-1)?.answer).toBe("14");
    expect(
      db.prepare("SELECT event_position FROM answers WHERE learner_id = ?").get(other),
    ).toEqual({ event_position: 1 });
  });

  it("leaves older positions unknown and appends after a populated upgrade even on clock rollback", () => {
    for (const file of [
      "0001_learners_questions_answers_notes.sql",
      "0002_sessions_attempts_marks.sql",
    ]) {
      copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
    }
    const db = open(":memory:", dir);
    const log = new TutorLog(db);
    const id = log.localLearner();
    log.addAnswer(id, "Q", "First");
    log.addAnswer(id, "Q", "Second");
    const before = db
      .prepare("SELECT id, response, created_at FROM answers ORDER BY created_at, id")
      .all();
    expect(migrate(db)).toContain(78);
    expect(migrate(db)).toEqual([]);
    expect(
      db
        .prepare(
          "SELECT id, response, created_at, event_position FROM answers ORDER BY created_at, id",
        )
        .all(),
    ).toEqual(before.map((r) => ({ ...r, event_position: null })));
    vi.setSystemTime(new Date("2023-11-13T22:13:20.000Z"));
    const latest = log.addQuestion(id, "Q");
    log.addAnswer(id, "Q", "New");
    expect(log.lastQuestion(id)?.id).toBe(latest);
    expect(log.answers(id).map((a) => a.answer)).toEqual([...before.map((r) => r.response), "New"]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("orders named-column batch inserts and rolls back positions inside an outer transaction", () => {
    const db = open();
    const log = new TutorLog(db);
    const id = log.localLearner();
    db.prepare(
      `INSERT INTO notes(id, learner_id, body, created_at, updated_at)
      VALUES (?, ?, 'one', ?, ?), (?, ?, 'two', ?, ?)`,
    ).run(
      ids.uuidv7(),
      id,
      ids.utcNow(),
      ids.utcNow(),
      ids.uuidv7(),
      id,
      ids.utcNow(),
      ids.utcNow(),
    );
    db.exec("BEGIN");
    log.addAnswer(id, "Uncommitted", "Test");
    log.addNote(id, "Uncommitted");
    expect(db.isTransaction).toBe(true);
    db.exec("ROLLBACK");
    log.addNote(id, "three");
    expect(log.lastQuestion(id)).toBeNull();
    expect(log.answers(id)).toEqual([]);
    expect(log.notes(id).map((n) => n.note)).toEqual(["one", "two", "three"]);
    expect(db.prepare("SELECT event_position FROM notes ORDER BY event_position").all()).toEqual(
      [1, 2, 3].map((event_position) => ({ event_position })),
    );
  });

  it("reserves the writer before reading and lets the peer recheck after commit", () => {
    const file = join(dir, "overlap.db");
    const db = open(file);
    const peerDb = open(file);
    // The same thread cannot release the first connection while its peer waits.
    peerDb.exec("PRAGMA busy_timeout = 0");
    const log = new TutorLog(db);
    const peer = new TutorLog(peerDb);
    const id = log.localLearner();
    const question = log.addQuestion(id, "Q");
    const read = log.lastQuestion.bind(log);
    const peerRead = vi.spyOn(peer, "lastQuestion");
    const overlap = vi.spyOn(log, "lastQuestion").mockImplementationOnce((learnerId) => {
      const snapshot = read(learnerId);
      expect(() => peer.addAnswer(id, "Q", "First")).toThrow(/locked|busy/i);
      expect(peerRead).not.toHaveBeenCalled();
      expect(peerDb.isTransaction).toBe(false);
      return snapshot;
    });
    expect(log.addAnswer(id, "Q", "First")).toBe(true);
    expect(overlap).toHaveBeenCalled();
    expect(db.isTransaction).toBe(false);
    expect(peer.addAnswer(id, "Q", "First")).toBe(false);
    expect(peer.addAnswer(id, "Q", "Second")).toBe(true);
    expect(answerLinks(db, id)).toEqual([question, question]);
    expect(log.answers(id).map((a) => a.answer)).toEqual(["First", "Second"]);
  });

  it("leaves a stale caller snapshot for the caller to roll back", () => {
    const file = join(dir, "deferred.db");
    const db = open(file);
    const log = new TutorLog(db);
    const peer = new TutorLog(open(file));
    const id = log.localLearner();
    log.addQuestion(id, "Q");
    db.exec("BEGIN");
    expect(log.answers(id)).toEqual([]);
    peer.addAnswer(id, "Q", "Changed");
    expect(() => log.addAnswer(id, "Q", "Stale")).toThrow(/locked|busy/i);
    expect(db.isTransaction).toBe(true);
    db.exec("ROLLBACK");
    expect(log.answers(id).map((a) => a.answer)).toEqual(["Changed"]);
    expect(log.addAnswer(id, "Q", "Changed")).toBe(false);
  });

  it("rolls back a failed answer and its new question without losing caller writes", () => {
    const db = open();
    const log = new TutorLog(db);
    const id = log.localLearner();
    db.exec(`CREATE TRIGGER reject_answer BEFORE INSERT ON answers
             BEGIN SELECT RAISE(ABORT, 'rejected answer'); END`);
    expect(() => log.addAnswer(id, "Standalone", "A")).toThrow(/rejected answer/);
    expect(db.isTransaction).toBe(false);
    expect(log.lastQuestion(id)).toBeNull();

    db.exec("BEGIN IMMEDIATE");
    log.addNote(id, "Keep");
    expect(() => log.addAnswer(id, "Nested", "B")).toThrow(/rejected answer/);
    expect(db.isTransaction).toBe(true);
    db.exec("COMMIT");
    expect(log.notes(id).map((n) => n.note)).toEqual(["Keep"]);
    expect(log.lastQuestion(id)).toBeNull();
    expect(log.answers(id)).toEqual([]);
  });

  it("stores both processes' answers to the latest prompt with a finite lock wait", async () => {
    const file = join(dir, "writers.db");
    const db = open(file);
    const log = new TutorLog(db);
    const id = log.localLearner();
    log.addQuestion(id, "Shared prompt");
    const latest = log.addQuestion(id, "Shared prompt");
    // Repeat the two-process workload from the review of #278 without retries.
    const count = 500;
    const labels = ["a", "b"];
    const writers = labels.map((label) =>
      fork(
        new URL("./fixtures/chat-writer.ts", import.meta.url),
        [file, id, label, String(count)],
        {
          execArgv: ["--import", "tsx"],
        },
      ),
    );
    let ready = 0;
    const finished = writers.map(
      (writer) =>
        new Promise<void>((resolve, reject) => {
          writer.once("error", reject);
          writer.once("message", () => {
            if (++ready === writers.length) for (const peer of writers) peer.send("go");
          });
          writer.once("close", (code) =>
            code === 0 ? resolve() : reject(new Error(`Chat writer exited with code ${code}`)),
          );
        }),
    );
    try {
      await Promise.all(finished);
    } finally {
      for (const writer of writers) if (writer.exitCode === null) writer.kill();
      await Promise.allSettled(finished);
    }
    const answers = log.answers(id).map((row) => row.answer);
    expect(answers).toHaveLength(labels.length * count);
    for (const label of labels) {
      expect(answers.filter((answer) => answer.startsWith(label))).toEqual(
        Array.from({ length: count }, (_, i) => label + i),
      );
    }
    expect(new Set(answerLinks(db, id))).toEqual(new Set([latest]));
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });
});
