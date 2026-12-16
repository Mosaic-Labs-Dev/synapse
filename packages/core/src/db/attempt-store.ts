import type { IrtQuestion } from "../model/irt.js";
import { generatedQuestion, questionForModel, type QuestionRow } from "./stored-question.js";

// Shared study history (ADR-0069, ADR-0076). TutorLog retains its separate
// chat retry policy. Here every submission is a distinct attempt.
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { RubricPart } from "../queue/types.js";
import { utcNow, uuidv7 } from "./ids.js";

export type StudySession = {
  id: string;
  startedAt: string;
  endedAt: string | null;
};

// Observed values and units follow A11.
const fraction = z.number().min(0).max(1);
const partMark = z.strictObject({
  rubricPartId: z.string(),
  /** Share of this part's available marks earned (C69). */
  score: fraction,
  markingConfidence: fraction.optional(),
  feedback: z.string().optional(),
  misconception: z.string().optional(),
});

const attempt = z.strictObject({
  sessionId: z.string(),
  questionId: z.string(),
  response: z.string(),
  responseTimeMs: z.number().nonnegative().optional(),
  /** Awarded points for the whole answer, only when supplied. */
  marks: z.number().nonnegative().optional(),
  markingConfidence: fraction.optional(),
  guessing: z.boolean().optional(),
  partMarks: z.array(partMark).optional(),
});
export type NewAttempt = z.infer<typeof attempt>;

export type StoredAttempt = {
  id: string;
  questionId: string;
  sessionId: string | null;
  response: string;
  createdAt: string;
  responseTimeMs: number | null;
  marks: number | null;
  markingConfidence: number | null;
  guessing: boolean | null;
};

export type NewGeneratedQuestion = z.input<typeof generatedQuestion>;
export type AttemptWithQuestion = StoredAttempt & { question: IrtQuestion };

export type StoredPartMark = {
  id: string;
  rubricPartId: string;
  itemId: string;
  score: number;
  markingConfidence: number | null;
  feedback: string | null;
  misconception: string | null;
};

type AttemptRow = Omit<StoredAttempt, "guessing"> & { guessing: 0 | 1 | null };

export class AttemptStore {
  constructor(private readonly db: DatabaseSync) {}

  /** Preserve attempts() order and read the questions in the same snapshot. */
  attemptsWithQuestions(learnerId: string): AttemptWithQuestion[] {
    this.db.exec("SAVEPOINT read_attempts");
    try {
      const history = this.attempts(learnerId);
      const rows = this.db
        .prepare(
          `SELECT id, format, difficulty, options FROM questions
           WHERE learner_id = ? AND id IN (
             SELECT question_id FROM answers WHERE learner_id = ?
           )`,
        )
        .all(learnerId, learnerId) as (QuestionRow & { id: string })[];
      const questions = new Map(rows.map((row) => [row.id, row]));
      const result = history.map((attempt) => {
        const row = questions.get(attempt.questionId);
        if (!row) throw new Error("Missing question for this learner's attempt");
        return { ...attempt, question: questionForModel(attempt.questionId, row) };
      });
      this.db.exec("RELEASE read_attempts");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK TO read_attempts; RELEASE read_attempts");
      throw error;
    }
  }

  startSession(learnerId: string): string {
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO sessions (id, learner_id, started_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, learnerId, now, now, now);
    return id;
  }

  endSession(learnerId: string, sessionId: string): void {
    const now = utcNow();
    const result = this.db
      .prepare(
        `UPDATE sessions SET ended_at = ?, updated_at = ?
         WHERE learner_id = ? AND id = ? AND ended_at IS NULL AND started_at <= ?`,
      )
      .run(now, now, learnerId, sessionId, now);
    if (!result.changes) {
      const open = this.db
        .prepare("SELECT 1 FROM sessions WHERE learner_id = ? AND id = ? AND ended_at IS NULL")
        .get(learnerId, sessionId);
      if (open) throw new Error("Clock precedes session start. Retry when the clock catches up.");
      throw new Error("No matching open session");
    }
  }

  sessions(learnerId: string): StudySession[] {
    return this.db
      .prepare(
        `SELECT id, started_at AS startedAt, ended_at AS endedAt
         FROM sessions WHERE learner_id = ? ORDER BY started_at, id`,
      )
      .all(learnerId) as StudySession[];
  }

  /** Record a generated question when shown, together with all its rubric parts. */
  addGeneratedQuestion(learnerId: string, input: NewGeneratedQuestion): string {
    const { format, prompt, difficulty, options, rubric } = generatedQuestion.parse(input);
    const id = uuidv7();
    const now = utcNow();
    this.db.exec("SAVEPOINT add_question");
    try {
      this.db
        .prepare(
          `INSERT INTO questions
             (id, learner_id, format, prompt, source, difficulty, options, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'generated', ?, ?, ?, ?)`,
        )
        .run(id, learnerId, format, prompt, difficulty, options, now, now);
      for (const part of rubric) this.addRubricPart(learnerId, id, part);
      this.db.exec("RELEASE add_question");
      return id;
    } catch (error) {
      this.db.exec("ROLLBACK TO add_question; RELEASE add_question");
      throw error;
    }
  }

  addRubricPart(learnerId: string, questionId: string, part: RubricPart): string {
    const { itemId, marks, criteria } = RubricPart.parse(part);
    if (itemId !== itemId.trim()) throw new Error("Rubric item ID has surrounding whitespace");
    const id = uuidv7();
    const now = utcNow();
    const result = this.db
      .prepare(
        `INSERT INTO rubric_parts
           (id, learner_id, question_id, item_id, marks, criteria, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM answers WHERE learner_id = ? AND question_id = ?)`,
      )
      .run(id, learnerId, questionId, itemId, marks, criteria, now, now, learnerId, questionId);
    if (!result.changes) throw new Error("Cannot extend a rubric after an answer");
    return id;
  }

  rubricParts(learnerId: string, questionId: string): (RubricPart & { id: string })[] {
    return this.db
      .prepare(
        `SELECT id, item_id AS itemId, marks, criteria FROM rubric_parts
         WHERE learner_id = ? AND question_id = ? ORDER BY item_id`,
      )
      .all(learnerId, questionId) as (RubricPart & { id: string })[];
  }

  // Run after the inserts in the same savepoint. Foreign keys and uniqueness
  // already guarantee distinct parts belonging to this question (ADR-0135).
  private checkSubmission(learnerId: string, data: NewAttempt): void {
    const ended = this.db
      .prepare("SELECT 1 FROM sessions WHERE learner_id = ? AND id = ? AND ended_at IS NOT NULL")
      .get(learnerId, data.sessionId);
    if (ended) throw new Error("The study session has ended");

    const parts = data.partMarks ?? [];
    if (!parts.length && data.marks === undefined && data.markingConfidence === undefined) return;
    const rubric = this.rubricParts(learnerId, data.questionId);
    if (!rubric.length) return;
    if (parts.length !== rubric.length) throw new Error("Incomplete rubric marks");
    if (data.marks === undefined) return;

    const available = new Map(rubric.map((part) => [part.id, part.marks]));
    const total = parts.reduce(
      (sum, part) => sum + part.score * available.get(part.rubricPartId)!,
      0,
    );
    // Allow binary rounding in nonnegative products and their sum (e.g. 0.1 + 0.2).
    const rounding = Number.EPSILON * parts.length * total;
    if (!Number.isFinite(total) || Math.abs(data.marks - total) > rounding)
      throw new Error("Total does not match rubric marks");
  }

  /** Save the answer and all supplied parts together, also inside an outer transaction. */
  addAttempt(learnerId: string, input: NewAttempt): string {
    const data = attempt.parse(input);
    const id = uuidv7();
    const now = utcNow();
    this.db.exec("SAVEPOINT add_attempt");
    try {
      this.db
        .prepare(
          `INSERT INTO answers
             (id, learner_id, question_id, session_id, response, response_time_ms,
              marks, marking_confidence, guessing, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          learnerId,
          data.questionId,
          data.sessionId,
          data.response,
          data.responseTimeMs ?? null,
          data.marks ?? null,
          data.markingConfidence ?? null,
          data.guessing === undefined ? null : Number(data.guessing),
          now,
          now,
        );
      if (data.partMarks?.length) {
        const insert = this.db.prepare(
          `INSERT INTO answer_part_marks
             (id, learner_id, question_id, answer_id, rubric_part_id, score,
              marking_confidence, feedback, misconception, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );
        for (const part of data.partMarks) {
          insert.run(
            uuidv7(),
            learnerId,
            data.questionId,
            id,
            part.rubricPartId,
            part.score,
            part.markingConfidence ?? null,
            part.feedback ?? null,
            part.misconception ?? null,
            now,
            now,
          );
        }
      }
      this.checkSubmission(learnerId, data);
      this.db.exec("RELEASE add_attempt");
      return id;
    } catch (error) {
      this.db.exec("ROLLBACK TO add_attempt; RELEASE add_attempt");
      throw error;
    }
  }

  /** Includes chat history. Missing observations stay null, including unknown guessing flags. */
  attempts(learnerId: string): StoredAttempt[] {
    const rows = this.db
      .prepare(
        `SELECT id, question_id AS questionId, session_id AS sessionId, response,
           created_at AS createdAt, response_time_ms AS responseTimeMs,
           marks, marking_confidence AS markingConfidence, guessing
         FROM answers WHERE learner_id = ? ORDER BY created_at, id`,
      )
      .all(learnerId) as AttemptRow[];
    return rows.map((row) => ({
      ...row,
      guessing: row.guessing === null ? null : Boolean(row.guessing),
    }));
  }

  /**
   * Items a marked attempt has asked about (ADR-0038): every item with a part
   * mark on any answer, so each item of a multi-item question counts. Lessons
   * and answers without part marks add nothing.
   */
  testedItemIds(learnerId: string): string[] {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT r.item_id AS itemId
         FROM answer_part_marks m JOIN rubric_parts r ON r.id = m.rubric_part_id
         WHERE m.learner_id = ? ORDER BY r.item_id`,
      )
      .all(learnerId) as { itemId: string }[];
    return rows.map((row) => row.itemId);
  }

  partMarks(learnerId: string, answerId: string): StoredPartMark[] {
    return this.db
      .prepare(
        `SELECT m.id, m.rubric_part_id AS rubricPartId, r.item_id AS itemId, m.score,
           m.marking_confidence AS markingConfidence, m.feedback, m.misconception
         FROM answer_part_marks m JOIN rubric_parts r ON r.id = m.rubric_part_id
         WHERE m.learner_id = ? AND m.answer_id = ? ORDER BY r.item_id`,
      )
      .all(learnerId, answerId) as StoredPartMark[];
  }
}
