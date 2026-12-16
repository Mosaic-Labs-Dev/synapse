import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { MIGRATIONS_DIR, migrate, openDatabase, TutorLog } from "../src/index.js";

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
    const learner = log.localLearner();
    const prompt = "Choose.\n1. Left\n2. Right";
    log.addAnswer(learner, prompt, "Left", "multiple-choice");
    const before = log.answers(learner);

    expect(migrate(db)).toContain(7);
    expect(migrate(db)).toEqual([]);
    expect(log.answers(learner)).toEqual(before);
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
