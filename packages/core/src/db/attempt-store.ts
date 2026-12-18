import type { IrtQuestion } from "../model/irt.js";
import type { PromptRefs } from "../prompts/prompts.js";
import {
  generatedQuestion,
  questionForModel,
  storedPrompts,
  type QuestionRow,
} from "./stored-question.js";

// Shared study history (ADR-0069, ADR-0076). TutorLog retains its separate
// chat retry policy. Here every submission is a distinct attempt.
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  deferralOf,
  followThroughFault,
  StepEvidenceInput,
  STEP_RULE_VERSION,
  type StepEvidence,
} from "../model/step-evidence.js";
import { NumericalRule } from "../queue/numerical.js";
import { NumericalRubricPart } from "../queue/types.js";
import { historyOrder } from "./history-order.js";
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
  /**
   * What each marked step showed about retrieval (ADR-0159). Optional: an
   * answer without it reads as unknown. A step needs a part mark here, and the
   * steps come in rubric order: a followed-through step names an earlier one.
   */
  stepEvidence: z.array(StepEvidenceInput).optional(),
});
export type NewAttempt = z.input<typeof attempt>;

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
    const { format, prompt, difficulty, options, rubric, prompts } = generatedQuestion.parse(input);
    const id = uuidv7();
    const now = utcNow();
    this.db.exec("SAVEPOINT add_question");
    try {
      this.db
        .prepare(
          `INSERT INTO questions
             (id, learner_id, format, prompt, source, difficulty, options, prompts,
              created_at, updated_at)
           VALUES (?, ?, ?, ?, 'generated', ?, ?, ?, ?, ?)`,
        )
        .run(id, learnerId, format, prompt, difficulty, options, prompts, now, now);
      for (const part of rubric) this.addRubricPart(learnerId, id, part);
      this.db.exec("RELEASE add_question");
      return id;
    } catch (error) {
      this.db.exec("ROLLBACK TO add_question; RELEASE add_question");
      throw error;
    }
  }

  /**
   * The prompt files that wrote a stored question, or null when it did not come
   * from one (chat questions, and rows stored before #595).
   */
  questionPrompts(learnerId: string, questionId: string): PromptRefs | null {
    const row = this.db
      .prepare("SELECT prompts FROM questions WHERE learner_id = ? AND id = ?")
      .get(learnerId, questionId) as { prompts: string | null } | undefined;
    if (!row) throw new Error("No question with this ID for this learner");
    return storedPrompts(row.prompts);
  }

  /** A numerical part keeps its marking rule (ADR-0099). */
  addRubricPart(learnerId: string, questionId: string, part: NumericalRubricPart): string {
    const { itemId, marks, criteria, numerical } = NumericalRubricPart.parse(part);
    if (itemId !== itemId.trim()) throw new Error("Rubric item ID has surrounding whitespace");
    const id = uuidv7();
    const now = utcNow();
    // Name the rule column only for a part that has one, so a part without a rule
    // writes the same row as before migration 0073.
    const [column, value] =
      numerical === undefined ? ["", []] : [", numerical", [JSON.stringify(numerical)]];
    // The rubric is frozen once the question has an answer (ADR-0135).
    const result = this.db
      .prepare(
        `INSERT INTO rubric_parts
           (id, learner_id, question_id, item_id, marks, criteria, created_at, updated_at${column})
         SELECT ?, ?, ?, ?, ?, ?, ?, ?${value.length ? ", ?" : ""}
         WHERE NOT EXISTS (SELECT 1 FROM answers WHERE learner_id = ? AND question_id = ?)`,
      )
      .run(
        id,
        learnerId,
        questionId,
        itemId,
        marks,
        criteria,
        now,
        now,
        ...value,
        learnerId,
        questionId,
      );
    if (!result.changes) throw new Error("Cannot extend a rubric after an answer");
    return id;
  }

  /** Each part of a stored question, with its numerical rule when it has one. */
  rubricParts(learnerId: string, questionId: string): (NumericalRubricPart & { id: string })[] {
    const rows = this.db
      .prepare(
        `SELECT id, item_id AS itemId, marks, criteria, numerical FROM rubric_parts
         WHERE learner_id = ? AND question_id = ? ORDER BY item_id`,
      )
      .all(learnerId, questionId) as {
      id: string;
      itemId: string;
      marks: number;
      criteria: string;
      numerical: string | null;
    }[];
    return rows.map(({ numerical, ...part }) =>
      numerical === null
        ? part
        : { ...part, numerical: NumericalRule.parse(JSON.parse(numerical)) },
    );
  }

  /**
   * Record the time on feedback after an answer (B18), raw and in whole
   * milliseconds. The first value counts: a re-rendered screen that reports
   * again does not restart the timing. Returns false when one was already set.
   */
  setFeedbackTime(learnerId: string, answerId: string, feedbackTimeMs: number): boolean {
    if (!Number.isFinite(feedbackTimeMs) || feedbackTimeMs < 0) {
      throw new RangeError("Feedback time must be a number of 0 or more");
    }
    const changed = this.db
      .prepare(
        `UPDATE answers SET feedback_time_ms = ?, updated_at = ?
         WHERE learner_id = ? AND id = ? AND feedback_time_ms IS NULL`,
      )
      .run(Math.round(feedbackTimeMs), utcNow(), learnerId, answerId);
    return changed.changes > 0;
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
    // Read only the columns the check needs: the store may still run on a
    // schema from before the numerical-rule column.
    const rubric = this.db
      .prepare("SELECT id, marks FROM rubric_parts WHERE learner_id = ? AND question_id = ?")
      .all(learnerId, data.questionId) as { id: string; marks: number }[];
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
      this.addStepEvidence(learnerId, data, id, now);
      this.checkSubmission(learnerId, data);
      this.db.exec("RELEASE add_attempt");
      return id;
    } catch (error) {
      this.db.exec("ROLLBACK TO add_attempt; RELEASE add_attempt");
      throw error;
    }
  }

  // Each step's evidence needs the part mark it describes in this attempt. The
  // deferral reason is what the review rule decides now, kept with its version.
  private addStepEvidence(
    learnerId: string,
    data: z.output<typeof attempt>,
    answerId: string,
    now: string,
  ): void {
    // The answer-level guess flag is copied to a step with none of its own, with
    // its origin, so replay reads one per-step flag (ADR-0159).
    const steps = (data.stepEvidence ?? []).map((step) =>
      data.guessing === undefined || step.guessed !== undefined
        ? step
        : { ...step, guessed: data.guessing, guessOrigin: "answer" as const },
    );
    if (!steps.length) return;
    const marked = new Set((data.partMarks ?? []).map((p) => p.rubricPartId));
    if (steps.some((s) => !marked.has(s.rubricPartId)))
      throw new Error("Step evidence needs a part mark for the same step");
    const fault = followThroughFault(
      steps.map((s) => ({
        id: s.rubricPartId,
        verdict: s.verdict,
        carriedFrom: s.carriedFromRubricPartId,
      })),
    );
    if (fault) throw new Error(fault);
    // A verdict never rewrites a mark: a followed-through step was marked in full.
    const score = new Map((data.partMarks ?? []).map((p) => [p.rubricPartId, p.score]));
    if (
      steps.some((s) => s.carriedFromRubricPartId !== undefined && score.get(s.rubricPartId) !== 1)
    )
      throw new Error("A followed-through step must have a full mark");
    const insert = this.db.prepare(
      `INSERT INTO answer_step_evidence
         (id, learner_id, question_id, answer_id, rubric_part_id, retrieval_verdict,
          verdict_source, helped, help_origin, guessed, guess_origin,
          carried_from_rubric_part_id, deferral_reason, rule_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const flag = (value: boolean | undefined) => (value === undefined ? null : Number(value));
    for (const step of steps) {
      insert.run(
        uuidv7(),
        learnerId,
        data.questionId,
        answerId,
        step.rubricPartId,
        step.verdict,
        step.source,
        flag(step.helped),
        step.helpOrigin ?? null,
        flag(step.guessed),
        step.guessOrigin ?? null,
        step.carriedFromRubricPartId ?? null,
        deferralOf({
          verdict: step.verdict,
          helped: step.helped ?? null,
          guessed: step.guessed ?? null,
          carriedFromRubricPartId: step.carriedFromRubricPartId ?? null,
        }),
        STEP_RULE_VERSION,
        now,
        now,
      );
    }
  }

  /**
   * The stored evidence for each step of one answer. A step with no row (a
   * legacy answer, or one stored without evidence) is not listed: read it as
   * unknown, never as a failure.
   */
  stepEvidence(learnerId: string, answerId: string): StepEvidence[] {
    const rows = this.db
      .prepare(
        `SELECT e.rubric_part_id AS rubricPartId, r.item_id AS itemId,
           e.retrieval_verdict AS verdict, e.verdict_source AS source, e.helped,
           e.help_origin AS helpOrigin, e.guessed, e.guess_origin AS guessOrigin,
           e.carried_from_rubric_part_id AS carriedFromRubricPartId,
           e.deferral_reason AS deferralReason, e.rule_version AS ruleVersion
         FROM answer_step_evidence e JOIN rubric_parts r ON r.id = e.rubric_part_id
         WHERE e.learner_id = ? AND e.answer_id = ? ORDER BY r.item_id`,
      )
      .all(learnerId, answerId) as unknown as (Omit<StepEvidence, "helped" | "guessed"> & {
      helped: 0 | 1 | null;
      guessed: 0 | 1 | null;
    })[];
    return rows.map((row) => ({
      ...row,
      helped: row.helped === null ? null : Boolean(row.helped),
      guessed: row.guessed === null ? null : Boolean(row.guessed),
    }));
  }

  /** Includes chat history. Missing observations stay null, including unknown guessing flags. */
  attempts(learnerId: string): StoredAttempt[] {
    const rows = this.db
      .prepare(
        `SELECT id, question_id AS questionId, session_id AS sessionId, response,
           created_at AS createdAt, response_time_ms AS responseTimeMs,
           marks, marking_confidence AS markingConfidence, guessing
         FROM answers WHERE learner_id = ? ORDER BY ${historyOrder(this.db, "answers", "ASC")}`,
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
