import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { QuestionSpec, questionForChat } from "../queue/types.js";
import { utcNow, uuidv7 } from "./ids.js";
import type { TutorLog } from "./tutor-log.js";

export interface ChatTurn {
  requestId?: string;
  question: string | QuestionSpec;
  previousAnswer?: string;
  note?: string;
}

/** Only a prompt returned as a string is current. A stale replay is history. */
export type ChatResult = string | { stale: true; prompt: string };

// JSON arrays preserve field boundaries. The spec schema fixes object key order.
// Digests are sensitive, even though they avoid a second copy of learner data.
function digest(fields: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}

/** One transaction includes both the receipt lookup and all writes (ADR-0092). */
export function askQuestion(
  db: DatabaseSync,
  log: TutorLog,
  learnerId: string,
  turn: ChatTurn,
): ChatResult {
  const { requestId, previousAnswer, note } = turn;
  if (requestId !== undefined && !requestId.trim())
    throw new Error("Expected a nonblank requestId");
  const question =
    typeof turn.question === "string" ? turn.question : QuestionSpec.parse(turn.question);
  const key = requestId === undefined ? null : digest([learnerId, requestId]);
  const payload = key && digest([learnerId, requestId, question, previousAnswer, note]);

  // Reserve the writer before any reads so a concurrent commit cannot make
  // our WAL snapshot stale. A caller owns its outer transaction.
  const nested = db.isTransaction;
  const finish = nested ? "RELEASE ask_question" : "COMMIT";
  db.exec(nested ? "SAVEPOINT ask_question" : "BEGIN IMMEDIATE");
  try {
    // Look up a completed turn before consulting the latest question. Another
    // question may already have been shown since the original response.
    if (key) {
      const receipt = db
        .prepare(
          `SELECT r.payload_digest, r.question_id, q.prompt FROM chat_requests r
         JOIN questions q ON q.learner_id = r.learner_id AND q.id = r.question_id
         WHERE r.learner_id = ? AND r.request_digest = ?`,
        )
        .get(learnerId, key);
      if (receipt) {
        if (receipt.payload_digest !== payload)
          throw new Error(
            "requestId already used with different inputs. Retry only with the original inputs. " +
              "Use a fresh ID for a new turn. Check the intended question before resubmitting any answer.",
          );
        const stale = log.lastQuestion(learnerId)?.id !== receipt.question_id;
        const prompt = receipt.prompt as string;
        db.exec(finish);
        return stale ? { stale, prompt } : prompt;
      }
    }
    const { prompt, format } = questionForChat(question);
    if (previousAnswer) {
      const previous = log.lastQuestion(learnerId);
      if (previous) log.addAnswer(learnerId, previous.prompt, previousAnswer);
    }
    if (note) log.addNote(learnerId, note);
    const questionId = log.addQuestion(learnerId, prompt, format);
    if (key) {
      const now = utcNow();
      db.prepare(
        `INSERT INTO chat_requests
         (id, learner_id, request_digest, payload_digest, question_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(uuidv7(), learnerId, key, payload, questionId, now, now);
    }
    db.exec(finish);
    return prompt;
  } catch (error) {
    if (db.isTransaction) {
      db.exec(nested ? "ROLLBACK TO ask_question; RELEASE ask_question" : "ROLLBACK");
    }
    throw error;
  }
}
