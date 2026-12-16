// Questions, answers and notes from the chat tutor, in the SQLite store
// (ADR-0069). Every row carries the learner's ID and UTC times.

import type { DatabaseSync } from "node:sqlite";
import { utcNow, uuidv7 } from "./ids.js";

export interface LoggedAnswer {
  question: string;
  answer: string;
  at: string;
}

export interface LoggedNote {
  note: string;
  at: string;
}

export class TutorLog {
  constructor(private readonly db: DatabaseSync) {}

  /** The learner for a local install: created on first use, then reused. */
  localLearner(): string {
    const lookup = this.db.prepare("SELECT id FROM learners");
    let rows = lookup.all();
    if (rows.length === 0) {
      // Both adapters can open the same installation. Recheck in the write.
      const now = utcNow();
      this.db
        .prepare(
          `INSERT INTO learners (id, created_at, updated_at)
         SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM learners)`,
        )
        .run(uuidv7(), now, now);
      rows = lookup.all();
    }
    if (rows.length !== 1) throw new Error("Ambiguous local learner");
    return rows[0]!.id as string;
  }

  /** Records a question shown to the learner; returns its ID. */
  addQuestion(learnerId: string, prompt: string): string {
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        "INSERT INTO questions (id, learner_id, format, prompt, source, created_at, updated_at) VALUES (?, ?, 'free-text', ?, 'chat', ?, ?)",
      )
      .run(id, learnerId, prompt, now, now);
    return id;
  }

  /** The question most recently shown, if any. */
  lastQuestion(learnerId: string): { id: string; prompt: string } | null {
    const row = this.db
      .prepare("SELECT id, prompt FROM questions WHERE learner_id = ? ORDER BY id DESC LIMIT 1")
      .get(learnerId) as { id: string; prompt: string } | undefined;
    return row ?? null;
  }

  /**
   * Saves an answer to a question. The latest question with the same prompt is
   * reused, or the question is recorded if new. The same answer to the same
   * question twice in a row is saved once. Returns whether it was saved.
   */
  addAnswer(learnerId: string, questionPrompt: string, response: string): boolean {
    const known = this.db
      .prepare(
        "SELECT id FROM questions WHERE learner_id = ? AND prompt = ? ORDER BY id DESC LIMIT 1",
      )
      .get(learnerId, questionPrompt) as { id: string } | undefined;
    const questionId = known?.id ?? this.addQuestion(learnerId, questionPrompt);
    const previous = this.db
      .prepare(
        "SELECT question_id, response FROM answers WHERE learner_id = ? ORDER BY id DESC LIMIT 1",
      )
      .get(learnerId) as { question_id: string; response: string } | undefined;
    if (previous && previous.question_id === questionId && previous.response === response)
      return false;
    const now = utcNow();
    this.db
      .prepare(
        "INSERT INTO answers (id, learner_id, question_id, response, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(uuidv7(), learnerId, questionId, response, now, now);
    return true;
  }

  addNote(learnerId: string, body: string, itemId: string | null = null): void {
    const now = utcNow();
    this.db
      .prepare(
        "INSERT INTO notes (id, learner_id, item_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(uuidv7(), learnerId, itemId, body, now, now);
  }

  answers(learnerId: string): LoggedAnswer[] {
    return this.db
      .prepare(
        `SELECT q.prompt AS question, a.response AS answer, a.created_at AS at
         FROM answers a JOIN questions q ON q.id = a.question_id
         WHERE a.learner_id = ? ORDER BY a.id`,
      )
      .all(learnerId) as unknown as LoggedAnswer[];
  }

  notes(learnerId: string): LoggedNote[] {
    return this.db
      .prepare("SELECT body AS note, created_at AS at FROM notes WHERE learner_id = ? ORDER BY id")
      .all(learnerId) as unknown as LoggedNote[];
  }

  /** Deletes everything held about the learner (ADR-0006, ADR-0069). */
  deleteLearner(learnerId: string): void {
    this.db.prepare("DELETE FROM learners WHERE id = ?").run(learnerId);
  }
}
