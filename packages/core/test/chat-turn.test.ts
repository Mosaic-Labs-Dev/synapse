import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { openDatabase, TutorLog, utcNow, uuidv7 } from "../src/index.js";

const turn = { requestId: "turn", question: "Next?", previousAnswer: "42", note: "Practised" };

it("scopes receipts and question references to their learner", () => {
  const db = openDatabase(":memory:");
  onTestFinished(() => db.close());
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const other = uuidv7();
  const now = utcNow();
  db.prepare("INSERT INTO learners (id,created_at,updated_at) VALUES (?, ?, ?)").run(
    other,
    now,
    now,
  );
  const different = { ...turn, question: "Other?" };
  expect(log.askQuestion(learner, turn)).toBe("Next?");
  expect(log.askQuestion(other, different)).toBe("Other?");
  expect(log.askQuestion(learner, turn)).toBe("Next?");
  expect(log.askQuestion(other, different)).toBe("Other?");
  expect(db.prepare("SELECT DISTINCT request_digest FROM chat_requests").all()).toHaveLength(2);
  expect(() =>
    db
      .prepare("UPDATE chat_requests SET question_id = ? WHERE learner_id = ?")
      .run(log.lastQuestion(other)!.id, learner),
  ).toThrow(/FOREIGN KEY/);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});

it("rolls back every turn write if the receipt fails, preserving a caller's transaction", () => {
  const db = openDatabase(":memory:");
  onTestFinished(() => db.close());
  const log = new TutorLog(db);
  const learner = log.localLearner();
  db.exec("BEGIN");
  const first = log.addQuestion(learner, "First?");
  db.exec(`CREATE TEMP TRIGGER fail_receipt BEFORE INSERT ON chat_requests
    WHEN NEW.learner_id IN (SELECT learner_id FROM questions WHERE prompt='Next?')
    BEGIN SELECT RAISE(ABORT, 'receipt failed'); END`);
  expect(() => log.askQuestion(learner, turn)).toThrow(/receipt failed/);
  expect(db.isTransaction).toBe(true);
  expect(log.answers(learner)).toEqual([]);
  expect(log.notes(learner)).toEqual([]);
  expect(db.prepare("SELECT id FROM questions").all()).toEqual([{ id: first }]);
  expect(db.prepare("SELECT id FROM chat_requests").all()).toEqual([]);
  db.exec("ROLLBACK");
  expect(log.askQuestion(learner, turn)).toBe("Next?");
});

function competingWriters() {
  const dir = mkdtempSync(join(tmpdir(), "chat-retry-"));
  const path = join(dir, "chat.db");
  const db = openDatabase(path);
  const other = openDatabase(path);
  // Avoid timestamp ties until #238 lands. These tests exercise writer locking.
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
    if (other.isOpen) other.close();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const log = new TutorLog(db);
  const learner = log.localLearner();
  const first = log.addQuestion(learner, "First?");
  vi.advanceTimersByTime(1);
  return { db, other, path, log, learner, first };
}

it("reserves the writer before reading and releases it for a competing retry", () => {
  const { db, other, log, learner } = competingWriters();
  // Both connections run on this thread. Waiting cannot release the first lock.
  other.exec("PRAGMA busy_timeout = 0");
  const competitor = new TutorLog(other);
  const original = log.lastQuestion.bind(log);
  vi.spyOn(log, "lastQuestion").mockImplementationOnce((id) => {
    const previous = original(id);
    expect(() => competitor.askQuestion(learner, turn)).toThrow(/locked|busy/i);
    expect(other.isTransaction).toBe(false);
    return previous;
  });
  expect(log.askQuestion(learner, turn)).toBe("Next?");
  expect(db.isTransaction).toBe(false);
  expect(competitor.askQuestion(learner, turn)).toBe("Next?");
  expect(db.prepare("SELECT id FROM questions").all()).toHaveLength(2);
  expect(db.prepare("SELECT id FROM chat_requests").all()).toHaveLength(1);
  expect(log.answers(learner)).toMatchObject([{ question: "First?", answer: "42" }]);
  expect(log.notes(learner)).toMatchObject([{ note: "Practised" }]);
});

it("lets a caller restart a stale transaction after a competing commit and replays after reopening", () => {
  const { db, other, path, log, learner, first } = competingWriters();
  db.exec("BEGIN");
  const original = log.lastQuestion.bind(log);
  vi.spyOn(log, "lastQuestion").mockImplementationOnce((id) => {
    const previous = original(id);
    expect(new TutorLog(other).askQuestion(learner, turn)).toBe("Next?");
    return previous;
  });
  expect(() => log.askQuestion(learner, turn)).toThrow(/locked|busy/i);
  expect(db.isTransaction).toBe(true);
  db.exec("ROLLBACK");
  expect(db.isTransaction).toBe(false);
  expect(log.askQuestion(learner, turn)).toBe("Next?");
  other.close();
  db.close();
  const reopened = openDatabase(path);
  try {
    expect(new TutorLog(reopened).askQuestion(learner, turn)).toBe("Next?");
    expect(reopened.prepare("SELECT question_id, response FROM answers").all()).toEqual([
      { question_id: first, response: "42" },
    ]);
    expect(reopened.prepare("SELECT id FROM questions").all()).toHaveLength(2);
    expect(reopened.prepare("SELECT id FROM notes").all()).toHaveLength(1);
    expect(reopened.prepare("SELECT id FROM chat_requests").all()).toHaveLength(1);
  } finally {
    reopened.close();
  }
});
