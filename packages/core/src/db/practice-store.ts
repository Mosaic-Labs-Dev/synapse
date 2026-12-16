import { createHash } from "node:crypto";
import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import { type Activity, readActivity, recentLimit } from "../activity.js";
import { markingResultSchema, type MarkingResult } from "../marking/result.js";
import type { IrtQuestion } from "../model/irt.js";
import { Question, questionForChat, QuestionSpec } from "../queue/types.js";
import { AttemptStore } from "./attempt-store.js";
import { utcNow, uuidv7 } from "./ids.js";

type Pending = { token: string; spec: QuestionSpec; difficulty: number; activity?: string };
type Lesson = Exclude<Activity, { criteria: string }>;
type Review = {
  itemId: string;
  score: number;
  question: IrtQuestion;
  reviewedAt: string;
  correction?: string;
  activity?: string;
};
type Result = { answer: string; score: number; feedback: string; itemId: string };

export class PracticeConflict extends Error {}

function checkedSpec(input: unknown, difficulty: number): QuestionSpec {
  const parsed = QuestionSpec.safeParse(input);
  if (!parsed.success || parsed.data.itemIds.length !== 1 || !Number.isFinite(difficulty)) {
    throw new PracticeConflict("Expected a single-item question with estimated difficulty");
  }
  return parsed.data;
}

// Preserve the two-field digest of existing free-text turns. QuestionSpec
// supplies a stable field order on both reads and writes.
function digest(spec: QuestionSpec, difficulty: number, activity?: string): string {
  const fields = activity === undefined ? [spec, difficulty] : [spec, difficulty, activity];
  return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}

// Bind the entire private record to this particular presentation. Replaying a
// lesson must never expose the target key, learner guidance or earlier turns.
function lessonDigest(
  learner: string,
  course: string,
  token: string,
  study: boolean,
  count: number,
  item: string,
  raw: string,
) {
  return createHash("sha256")
    .update(JSON.stringify([learner, course, token, study, count, item, raw]))
    .digest("hex");
}

function readLesson(raw: string, study: boolean, itemId: string) {
  try {
    const { attempt, lessons, instruction } = readActivity(raw);
    if ("criteria" in attempt || (!study && (lessons || instruction !== undefined)))
      throw new PracticeConflict();
    const { kind, prompt, visual } = attempt;
    // Keep each lesson bound to its own item even if a later request
    // redirects to a different topic before the next assessment.
    const turns = study
      ? [
          ...(lessons ?? []),
          { itemId, kind, prompt, ...(instruction ? { instruction } : {}) },
        ].slice(-recentLimit)
      : undefined;
    return { kind, turns, view: { kind, prompt, ...(visual ? { visual } : {}) } };
  } catch {
    // Neither JSON nor schema errors may include fragments of the record.
    throw new PracticeConflict("Invalid pending lesson");
  }
}

function parsePrivateJson(text: unknown): unknown {
  if (typeof text !== "string") throw new PracticeConflict("Missing practice data");
  try {
    return JSON.parse(text);
  } catch {
    // Do not include private JSON excerpts in an error.
    throw new PracticeConflict("Invalid practice data");
  }
}

const questionFields = `p.id AS token, p.question_id, p.spec_digest,
  q.prompt, q.format, q.source, q.difficulty, q.options, r.item_id, r.marks, r.criteria,
  g.choice_stem, g.correct_option, g.activity`;
const questionJoins = `JOIN questions q ON q.learner_id = p.learner_id AND q.id = p.question_id
  LEFT JOIN guided_activities g ON g.learner_id = p.learner_id AND g.practice_id = p.id`;

// Check the private activity and the displayed copy before resuming or
// replaying a review. Never try to split a numbered list back into choices.
function restore(row: Record<string, SQLOutputValue>): Pending {
  const difficulty = row.difficulty as number;
  const activity = row.activity as string | null;
  const spec = checkedSpec(
    {
      version: 1,
      format: row.format,
      itemIds: [row.item_id],
      rubric: [{ itemId: row.item_id, marks: row.marks, criteria: row.criteria }],
      ...(row.format === "multiple-choice"
        ? {
            answerType: "single-choice",
            prompt: row.choice_stem,
            options: parsePrivateJson(row.options),
            correctOption: row.correct_option,
          }
        : { answerType: "text", prompt: row.prompt }),
    },
    difficulty,
  );
  if (
    row.source !== "generated" ||
    (spec.format === "free-text" && row.correct_option !== null) ||
    questionForChat(spec).prompt !== row.prompt ||
    digest(spec, difficulty, activity ?? undefined) !== row.spec_digest
  ) {
    throw new PracticeConflict("Practice question changed");
  }
  return {
    token: row.token as string,
    spec,
    difficulty,
    ...(activity === null ? {} : { activity }),
  };
}

// Only the explicitly bound mark counts. A chat answer can share a question.
const completed = `FROM practice_questions p
  JOIN answers a ON a.learner_id = p.learner_id AND a.id = p.answer_id
  JOIN rubric_parts r ON r.learner_id = p.learner_id AND r.id = p.rubric_part_id
  JOIN answer_part_marks m ON m.learner_id = p.learner_id
    AND m.answer_id = p.answer_id AND m.rubric_part_id = r.id`;

export class PracticeStore {
  private readonly attempts: AttemptStore;

  constructor(
    private readonly db: DatabaseSync,
    private readonly learnerId: string,
    private readonly course: string,
  ) {
    this.attempts = new AttemptStore(db);
  }

  /** Server only. Activity can include private marking data. */
  history(): Review[] {
    const rows = this.db
      .prepare(
        `SELECT ${questionFields}, m.score, m.feedback, a.created_at AS reviewedAt
         ${completed} ${questionJoins}
         WHERE p.learner_id = ? AND p.course_digest = ? ORDER BY p.position`,
      )
      .all(this.learnerId, this.course);
    return rows.map((row) => {
      const { spec, difficulty, activity } = restore(row);
      const { question_id: id, score } = row;
      const reviewedAt = Question.shape.createdAt.safeParse(row.reviewedAt);
      if (typeof score !== "number" || typeof id !== "string" || !reviewedAt.success) {
        throw new Error("Invalid practice history");
      }
      return {
        itemId: spec.itemIds[0]!,
        score,
        reviewedAt: reviewedAt.data,
        ...(score < 1 && typeof row.feedback === "string" ? { correction: row.feedback } : {}),
        ...(activity === undefined ? {} : { activity }),
        question: {
          id,
          format: spec.format,
          difficulty,
          ...(spec.format === "multiple-choice" ? { options: spec.options } : {}),
        },
      };
    });
  }

  /** Server only. Rebuild the v1 spec (A12) in a single snapshot. */
  pending(): Pending | undefined {
    return this.current()?.pending;
  }

  /** Read the next turn and the history it follows from one SQLite snapshot.
   * An omitted study mode is the legacy assessment-only route. */
  resume(continuation?: string, study?: boolean) {
    return this.transaction(() => {
      const pending = this.pending();
      const history = pending ? [] : this.history();
      const lesson = this.lesson(history.length);
      if (
        (lesson && (pending || lesson.study !== study)) ||
        (continuation !== undefined && continuation !== lesson?.continuation)
      )
        throw new PracticeConflict("Lesson changed");
      return { pending, history, lesson };
    }, "BEGIN");
  }

  private lesson(expectedCount: number) {
    const row = this.db
      .prepare(
        `SELECT id, item_id, study, answer_count, activity, lesson_digest
         FROM pending_lessons WHERE learner_id = ? AND course_digest = ?`,
      )
      .get(this.learnerId, this.course);
    if (!row) return undefined;
    const { id: continuation, item_id: itemId, activity } = row;
    const study = row.study === 1;
    if (
      typeof continuation !== "string" ||
      typeof itemId !== "string" ||
      typeof activity !== "string" ||
      row.answer_count !== expectedCount ||
      row.lesson_digest !==
        lessonDigest(
          this.learnerId,
          this.course,
          continuation,
          study,
          expectedCount,
          itemId,
          activity,
        )
    )
      throw new PracticeConflict("Lesson changed");
    return { continuation, study, itemId, ...readLesson(activity, study, itemId) };
  }

  // Compare again under the writer lock after generation. A different writer
  // may have replaced the lesson without changing the number of answers.
  private advance(expectedCount: number, continuation?: string) {
    const progress = this.db
      .prepare(
        `SELECT COUNT(answer_id) AS count, COALESCE(MAX(position) + 1, 0) AS position
         FROM practice_questions WHERE learner_id = ? AND course_digest = ?`,
      )
      .get(this.learnerId, this.course)!;
    if (progress.count !== expectedCount) throw new PracticeConflict("Practice history changed");
    const lesson = this.lesson(expectedCount);
    if (lesson?.continuation !== continuation) throw new PracticeConflict("Lesson changed");
    if (lesson) {
      const removed = this.db
        .prepare(
          "DELETE FROM pending_lessons WHERE learner_id = ? AND course_digest = ? AND id = ?",
        )
        .run(this.learnerId, this.course, lesson.continuation);
      if (!removed.changes) throw new PracticeConflict("Lesson changed");
    }
    return { lesson, position: progress.position! };
  }

  publishLesson(
    activity: Lesson,
    itemId: string,
    expectedCount: number,
    previous: { continuation: string } | undefined,
    instruction: string,
    study: boolean,
  ) {
    return this.transaction(() => {
      const { lesson } = this.advance(expectedCount, previous?.continuation);
      if (this.pending() || (lesson && lesson.study !== study)) throw new PracticeConflict();
      const token = uuidv7();
      const now = utcNow();
      // The current prompt is part of the window, so keep only the preceding
      // C97 - 1 lessons. The original guided mode discards requests after use.
      const raw = JSON.stringify(
        study
          ? {
              attempt: activity,
              ...(instruction ? { instruction } : {}),
              ...(lesson?.turns ? { lessons: lesson.turns.slice(1 - recentLimit) } : {}),
            }
          : activity,
      );
      this.db
        .prepare(
          `INSERT INTO pending_lessons
             (id, learner_id, course_digest, study, answer_count, item_id,
              activity, lesson_digest, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          token,
          this.learnerId,
          this.course,
          Number(study),
          expectedCount,
          itemId,
          raw,
          lessonDigest(this.learnerId, this.course, token, study, expectedCount, itemId, raw),
          now,
          now,
        );
      const stored = this.lesson(expectedCount);
      if (stored?.continuation !== token) throw new PracticeConflict();
      return stored;
    });
  }

  private current() {
    const rows = this.db
      .prepare(
        `SELECT ${questionFields}, p.session_id, p.rubric_part_id, r.id
         FROM practice_questions p
         ${questionJoins}
         JOIN rubric_parts r ON r.learner_id = p.learner_id AND r.question_id = q.id
         WHERE p.learner_id = ? AND p.course_digest = ? AND p.answer_id IS NULL`,
      )
      .all(this.learnerId, this.course);
    const row = rows[0];
    if (!row) return undefined;
    if (rows.length !== 1 || row.id !== row.rubric_part_id) {
      throw new PracticeConflict("Practice rubric changed");
    }
    return {
      pending: restore(row),
      sessionId: row.session_id as string,
      questionId: row.question_id as string,
      rubricPartId: row.rubric_part_id as string,
    };
  }

  publish(
    input: QuestionSpec,
    difficulty: number,
    expectedCount: number,
    activity?: string,
    continuation?: string,
  ): Pending {
    return this.transaction(() => {
      const { position, lesson } = this.advance(expectedCount, continuation);
      const existing = this.pending();
      if (existing && lesson) throw new PracticeConflict();
      if (existing) return existing;

      const spec = checkedSpec(input, difficulty);
      if (activity !== undefined) parsePrivateJson(activity);
      const sessionId = this.attempts.startSession(this.learnerId);
      const questionId = this.attempts.addGeneratedQuestion(this.learnerId, { spec, difficulty });
      const [part] = this.attempts.rubricParts(this.learnerId, questionId);
      const token = uuidv7();
      const now = utcNow();
      this.db
        .prepare(
          `INSERT INTO practice_questions
             (id, learner_id, course_digest, position, session_id, question_id,
              rubric_part_id, spec_digest, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          token,
          this.learnerId,
          this.course,
          position,
          sessionId,
          questionId,
          part!.id,
          digest(spec, difficulty, activity),
          now,
          now,
        );
      const choice = spec.format === "multiple-choice" ? spec : undefined;
      if (choice || activity !== undefined) {
        this.db
          .prepare(
            `INSERT INTO guided_activities
               (id, learner_id, practice_id, choice_stem, correct_option, activity, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            uuidv7(),
            this.learnerId,
            token,
            choice?.prompt ?? null,
            choice?.correctOption ?? null,
            activity ?? null,
            now,
            now,
          );
      }
      // SQLite text round trips can change malformed Unicode. Roll back before
      // leaving an unreadable pending turn in the learner's course.
      const stored = this.pending();
      if (!stored || stored.token !== token) throw new PracticeConflict();
      return stored;
    });
  }

  result(token: string): Result | undefined {
    const row = this.db
      .prepare(
        `SELECT a.response AS answer, m.score, m.feedback, r.item_id AS itemId
         ${completed}
         WHERE p.learner_id = ? AND p.course_digest = ? AND p.id = ?`,
      )
      .get(this.learnerId, this.course, token) as Result | undefined;
    return row && { ...row };
  }

  save(token: string, answer: string, responseTimeMs: number, mark: MarkingResult): Result {
    return this.transaction(() => {
      const saved = this.result(token);
      if (saved) {
        if (saved.answer !== answer) throw new PracticeConflict("Answer already submitted");
        return saved;
      }
      const current = this.current();
      if (!current || current.pending.token !== token) {
        throw new PracticeConflict("No matching practice question");
      }
      const {
        sessionId,
        questionId,
        rubricPartId,
        pending: { spec },
      } = current;
      const parsed = markingResultSchema(spec).safeParse(mark);
      if (!parsed.success) throw new Error("Invalid practice mark");
      if (
        typeof answer !== "string" ||
        !answer.trim() ||
        !Number.isFinite(responseTimeMs) ||
        responseTimeMs < 0
      ) {
        throw new Error("Invalid practice response");
      }

      // A11 stores awarded points on the answer and the earned share on its part.
      const { itemId, ...part } = parsed.data.parts[0]!;
      const answerId = this.attempts.addAttempt(this.learnerId, {
        sessionId,
        questionId,
        response: answer,
        responseTimeMs,
        marks: part.score * spec.rubric[0]!.marks,
        markingConfidence: part.markingConfidence,
        partMarks: [{ rubricPartId, ...part }],
      });
      const linked = this.db
        .prepare(
          `UPDATE practice_questions SET answer_id = ?, updated_at = ?
           WHERE learner_id = ? AND course_digest = ? AND id = ? AND answer_id IS NULL`,
        )
        .run(answerId, utcNow(), this.learnerId, this.course, token);
      if (!linked.changes) throw new PracticeConflict("Practice question already answered");
      this.attempts.endSession(this.learnerId, sessionId);
      const result = this.result(token);
      if (
        !result ||
        result.answer !== answer ||
        result.feedback !== part.feedback ||
        result.itemId !== itemId
      )
        throw new Error("Invalid stored practice response");
      return result;
    });
  }

  // Reserve the writer before checking for races. No model call holds a lock.
  private transaction<T>(work: () => T, begin: "BEGIN" | "BEGIN IMMEDIATE" = "BEGIN IMMEDIATE"): T {
    const nested = this.db.isTransaction;
    this.db.exec(nested ? "SAVEPOINT practice" : begin);
    try {
      const result = work();
      this.db.exec(nested ? "RELEASE practice" : "COMMIT");
      return result;
    } catch (error) {
      if (this.db.isTransaction) {
        this.db.exec(nested ? "ROLLBACK TO practice; RELEASE practice" : "ROLLBACK");
      }
      throw error;
    }
  }
}
