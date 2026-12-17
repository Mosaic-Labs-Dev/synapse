// Contested marks in the SQLite store (ADR-0069, #146). One learner's rows
// only. A contest flags a whole answer (not one rubric part, #715) as marked
// wrong in the learner's view.
// It never changes the answer or its part marks, and nothing here re-marks
// or discounts the attempt: that policy is open research (#489).
import type { DatabaseSync } from "node:sqlite";
import { utcNow, uuidv7 } from "./ids.js";

export interface ContestedMark {
  id: string;
  answerId: string;
  questionId: string;
  /** The learner's own words, or null when they gave none. */
  reason: string | null;
  createdAt: string;
}

export class ContestedMarks {
  constructor(private readonly db: DatabaseSync) {}

  /**
   * Flag one of the learner's answers as contested and return the contest ID.
   * An answer is flagged once: contesting it again returns the first contest
   * unchanged. Throws when the learner has no answer with this ID.
   */
  contest(learnerId: string, answerId: string, reason?: string): string {
    const existing = this.forAnswer(learnerId, answerId);
    if (existing) return existing.id;
    const answer = this.db
      .prepare("SELECT question_id FROM answers WHERE learner_id = ? AND id = ?")
      .get(learnerId, answerId) as { question_id: string } | undefined;
    if (!answer) throw new Error("No answer with this ID for this learner");
    const trimmed = reason?.trim();
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO contested_marks
           (id, learner_id, question_id, answer_id, reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, learnerId, answer.question_id, answerId, trimmed ? trimmed : null, now, now);
    return id;
  }

  /** Whether the learner has contested this answer. */
  isContested(learnerId: string, answerId: string): boolean {
    return this.forAnswer(learnerId, answerId) !== null;
  }

  /** The learner's contest of this answer, or null. */
  forAnswer(learnerId: string, answerId: string): ContestedMark | null {
    const row = this.db
      .prepare(`${SELECT} WHERE learner_id = ? AND answer_id = ?`)
      .get(learnerId, answerId) as ContestedMark | undefined;
    return row ?? null;
  }

  /** The learner's contests by time. Order within one millisecond is unspecified. */
  list(learnerId: string): ContestedMark[] {
    return this.db
      .prepare(`${SELECT} WHERE learner_id = ? ORDER BY created_at, id`)
      .all(learnerId) as unknown as ContestedMark[];
  }
}

const SELECT = `SELECT id, answer_id AS answerId, question_id AS questionId, reason,
  created_at AS createdAt FROM contested_marks`;
