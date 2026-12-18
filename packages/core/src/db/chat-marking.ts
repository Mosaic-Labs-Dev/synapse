// Save a chat answer that code can mark (#744). The question was shown as
// plain text; its key arrives with the answer, after the attempt (ADR-0080,
// pre-attempt boundary). The mark, and any misconception a picked distractor
// stands for (ADR-0042), are stored with the attempt.

import type { DatabaseSync } from "node:sqlite";
import { markInCode, type CodeAnswer } from "../marking/code.js";
import type { MarkingResult } from "../marking/result.js";
import { QuestionSpec, questionForChat } from "../queue/types.js";
import { AttemptStore } from "./attempt-store.js";
import { utcNow } from "./ids.js";
import type { TutorLog } from "./tutor-log.js";

export type ChatMarkOutcome =
  | { status: "marked"; result: MarkingResult; questionId: string }
  | { status: "already-saved" }
  /** Code cannot mark it. Nothing was saved: the caller saves the answer for the model marker. */
  | { status: "not-auto-markable"; reason: string };

/**
 * Mark the answer to the question shown last and save the mark. The key binds
 * to that question: its displayed text must match, and a question that already
 * has a rubric keeps it. Returns `not-auto-markable`, having saved nothing,
 * when code cannot mark the answer or no matching question was shown.
 */
export function recordChatMark(
  db: DatabaseSync,
  log: TutorLog,
  learnerId: string,
  question: QuestionSpec,
  answer: CodeAnswer,
): ChatMarkOutcome {
  const spec = QuestionSpec.parse(question);
  const outcome = markInCode(spec, answer);
  if (outcome.status !== "marked") return outcome;
  const { prompt } = questionForChat(spec);
  const attempts = new AttemptStore(db);
  const nested = db.isTransaction;
  db.exec(nested ? "SAVEPOINT chat_mark" : "BEGIN IMMEDIATE");
  const finish = () => db.exec(nested ? "RELEASE chat_mark" : "COMMIT");
  try {
    let shown = log.lastQuestion(learnerId, { includeMarked: true });
    if (shown?.prompt !== prompt) {
      finish();
      return {
        status: "not-auto-markable",
        reason: "The question does not match the last question shown",
      };
    }
    const parts = attempts.rubricParts(learnerId, shown.id);
    if (parts.length > 0 && !sameRubric(parts, spec.rubric)) {
      throw new Error("The rubric differs from the one saved for this question");
    }
    const last = db
      .prepare(
        "SELECT question_id, response FROM answers WHERE learner_id = ? ORDER BY id DESC LIMIT 1",
      )
      .get(learnerId) as { question_id: string; response: string } | undefined;
    if (last?.question_id === shown.id && last.response === answer.response) {
      finish();
      return { status: "already-saved" };
    }

    if (parts.length === 0) {
      // The rubric is frozen after a first answer (ADR-0135). An earlier ungraded
      // chat answer leaves this question without one, so mark on a new question
      // with the same prompt instead.
      const answered = db
        .prepare("SELECT 1 FROM answers WHERE learner_id = ? AND question_id = ?")
        .get(learnerId, shown.id);
      if (answered) {
        shown = { ...shown, id: log.addQuestion(learnerId, shown.prompt, shown.format) };
      }
      // A plain question with numbered choices was logged as free text (ADR-0080).
      const options = spec.format === "multiple-choice" ? JSON.stringify(spec.options) : null;
      db.prepare(
        "UPDATE questions SET format = ?, options = ?, updated_at = ? WHERE learner_id = ? AND id = ?",
      ).run(spec.format, options, utcNow(), learnerId, shown.id);
      for (const part of spec.rubric) {
        parts.push({ ...part, id: attempts.addRubricPart(learnerId, shown.id, part) });
      }
    }

    const byItem = new Map(parts.map((part) => [part.itemId, part]));
    const marks = outcome.result.parts.map(
      ({ itemId, retrieval: _r, carriedFrom: _c, ...mark }) => {
        const part = byItem.get(itemId)!;
        return { rubricPartId: part.id, available: part.marks, ...mark };
      },
    );
    // Code marked this answer. Its verdict, if it has one, is stored per step (ADR-0159).
    // In rubric order, so a followed-through step comes after the step it follows.
    const rubricOrder = new Map(spec.rubric.map((part, index) => [part.itemId, index]));
    const inRubricOrder = [...outcome.result.parts].sort(
      (a, b) => rubricOrder.get(a.itemId)! - rubricOrder.get(b.itemId)!,
    );
    const stepEvidence = inRubricOrder.map(({ itemId, retrieval, carriedFrom }) => ({
      rubricPartId: byItem.get(itemId)!.id,
      verdict: retrieval ?? ("unknown" as const),
      source: "code" as const,
      ...(carriedFrom === undefined
        ? {}
        : { carriedFromRubricPartId: byItem.get(carriedFrom)!.id }),
    }));
    const sessionId = attempts.startSession(learnerId);
    attempts.addAttempt(learnerId, {
      sessionId,
      questionId: shown.id,
      response: answer.response,
      marks: marks.reduce((sum, mark) => sum + mark.score * mark.available, 0),
      partMarks: marks.map(({ available: _, ...mark }) => mark),
      stepEvidence,
    });
    attempts.endSession(learnerId, sessionId);
    finish();
    return { status: "marked", result: outcome.result, questionId: shown.id };
  } catch (error) {
    if (db.isTransaction) {
      db.exec(nested ? "ROLLBACK TO chat_mark; RELEASE chat_mark" : "ROLLBACK");
    }
    throw error;
  }
}

function sameRubric(
  saved: { itemId: string; marks: number; criteria: string; numerical?: unknown }[],
  rubric: QuestionSpec["rubric"],
): boolean {
  const key = (part: (typeof saved)[number]) =>
    JSON.stringify([part.itemId, part.marks, part.criteria, part.numerical ?? null]);
  const sorted = (parts: (typeof saved)[number][]) => parts.map(key).sort();
  return JSON.stringify(sorted(saved)) === JSON.stringify(sorted(rubric));
}
