// Questions, answers and notes from the chat tutor, in the SQLite store
// (ADR-0069). Every row carries the learner's ID and UTC times.

import { AsyncLocalStorage } from "node:async_hooks";
import { askQuestion, type ChatResult, type ChatTurn } from "./chat-turn.js";
import { recordChatMark, type ChatMarkOutcome } from "./chat-marking.js";
import type { CodeAnswer } from "../marking/code.js";
import type { DatabaseSync } from "node:sqlite";
import type { QuestionFormat, QuestionSpec } from "../queue/types.js";
import { historyOrder } from "./history-order.js";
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

// The study loop opens its own TutorLog on the same connection. Bind its
// identity to the request, including across awaits and concurrent requests.
const request = new AsyncLocalStorage<{ db: DatabaseSync; learnerId: string }>();

export class TutorLog {
  constructor(private readonly db: DatabaseSync) {}

  /** Run one authenticated request with the identity resolved by the guard. */
  withLearner<T>(learnerId: string, run: () => T): T {
    return request.run({ db: this.db, learnerId }, run);
  }

  /** Students eligible for local practice, excluding even revoked keys. */
  localLearners(): string[] {
    // A pre-key database can be opened with only its original migrations.
    // Once the migration is recorded, a missing table must fail closed.
    const hasKeys = this.db
      .prepare(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'access_keys' " +
          "UNION ALL SELECT 1 FROM schema_migrations WHERE name = '0020_access_keys.sql'",
      )
      .get();
    const locals = this.db
      .prepare(
        hasKeys
          ? `SELECT id FROM learners
       WHERE NOT EXISTS (SELECT 1 FROM access_keys WHERE learner_id = learners.id)
       ORDER BY id`
          : "SELECT id FROM learners ORDER BY id",
      )
      .all()
      .map((row) => String(row.id));
    // Imports preserve IDs. An older ID must never silently take over a
    // local install. Only the operator can select a record, never an MCP argument.
    const selected = process.env.VANILLA_LOCAL_LEARNER_ID;
    if (selected === undefined) return locals;
    if (!locals.includes(selected)) {
      throw new Error("VANILLA_LOCAL_LEARNER_ID must identify an existing local learner");
    }
    return [selected];
  }

  /**
   * Use the authenticated learner inside an HTTP request. Outside a request,
   * the learner for a local install is created on first use, then reused. A
   * learner who was ever issued an access key is a self-hosted student and is
   * never chosen, so stdio and HTTP students stay separate (ADR-0126).
   */
  localLearner(): string {
    const active = request.getStore();
    if (active) {
      if (active.db !== this.db) throw new Error("Learner belongs to another store");
      return active.learnerId;
    }
    const locals = this.localLearners();
    if (locals.length > 1) {
      throw new Error("Multiple local learners. Set VANILLA_LOCAL_LEARNER_ID to choose one.");
    }
    const [local] = locals;
    if (local) return local;
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)")
      .run(id, now, now);
    return id;
  }

  /** Records a question shown to the learner; returns its ID. */
  addQuestion(learnerId: string, prompt: string, format: QuestionFormat = "free-text"): string {
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        "INSERT INTO questions (id, learner_id, format, prompt, source, created_at, updated_at) VALUES (?, ?, ?, ?, 'chat', ?, ?)",
      )
      .run(id, learnerId, format, prompt, now, now);
    return id;
  }

  // A log can stay open across migration 0002. Filter before ordering so
  // a study question cannot displace a chat turn, even when UUID times tie.
  // `includeMarked` also keeps chat questions that code has since marked, so a
  // retry of a marked chat answer still finds its question (ADR-0135).
  private chatQuestionFilter(includeMarked = false): string {
    const hasStudy = this.db
      .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'rubric_parts'")
      .get();
    if (!hasStudy) return "";
    if (includeMarked) return "AND source = 'chat'";
    return `AND source = 'chat'
      AND NOT EXISTS (SELECT 1 FROM rubric_parts r
        WHERE r.learner_id = questions.learner_id AND r.question_id = questions.id)
      AND NOT EXISTS (SELECT 1 FROM answers a
        WHERE a.learner_id = questions.learner_id AND a.question_id = questions.id
        AND a.session_id IS NOT NULL)`;
  }

  /** The chat question most recently shown, if any. */
  lastQuestion(
    learnerId: string,
    options: { includeMarked?: boolean } = {},
  ): { id: string; prompt: string; format: QuestionFormat } | null {
    const row = this.db
      .prepare(
        `SELECT id, prompt, format FROM questions WHERE learner_id = ?
         ${this.chatQuestionFilter(options.includeMarked)} ORDER BY ${historyOrder(this.db, "questions", "DESC")} LIMIT 1`,
      )
      .get(learnerId) as { id: string; prompt: string; format: QuestionFormat } | undefined;
    return row ?? null;
  }

  /**
   * Reuses the latest matching chat question, excluding study records.
   * Plain replies have no format and can refer to any displayed chat question.
   * Saves consecutive identical answers to one question once.
   */
  addAnswer(
    learnerId: string,
    questionPrompt: string,
    response: string,
    format?: QuestionFormat,
  ): boolean {
    // Reserve the writer before reading. A stale WAL snapshot cannot be
    // promoted even with a busy timeout. A caller owns its outer transaction.
    const nested = this.db.isTransaction;
    this.db.exec(nested ? "SAVEPOINT chat_answer" : "BEGIN IMMEDIATE");
    try {
      const saved = this.saveChatAnswer(learnerId, questionPrompt, response, format);
      this.db.exec(nested ? "RELEASE chat_answer" : "COMMIT");
      return saved;
    } catch (error) {
      if (this.db.isTransaction) {
        this.db.exec(nested ? "ROLLBACK TO chat_answer; RELEASE chat_answer" : "ROLLBACK");
      }
      throw error;
    }
  }

  private saveChatAnswer(
    learnerId: string,
    questionPrompt: string,
    response: string,
    format?: QuestionFormat,
  ): boolean {
    // A chat client may echo only the stem of the question just shown.
    // Require the numbered choice boundary used by questionForChat.
    const latest = format === undefined ? this.lastQuestion(learnerId) : null;
    if (latest?.format === "multiple-choice") {
      const choices = latest.prompt.lastIndexOf("\n1. ");
      if (choices > 0 && latest.prompt.slice(0, choices) === questionPrompt) {
        questionPrompt = latest.prompt;
      }
    }
    const chatOnly = this.chatQuestionFilter();
    const known = this.db
      .prepare(
        `SELECT id FROM questions
         WHERE learner_id = ? AND prompt = ? AND format = COALESCE(?, format)
         ${chatOnly} ORDER BY ${historyOrder(this.db, "questions", "DESC")} LIMIT 1`,
      )
      .get(learnerId, questionPrompt, format ?? null) as { id: string } | undefined;
    const questionId = known?.id ?? this.addQuestion(learnerId, questionPrompt, format);
    const previous = this.db
      .prepare(
        `SELECT question_id, response FROM answers WHERE learner_id = ?
         ${chatOnly ? "AND session_id IS NULL" : ""} ORDER BY ${historyOrder(this.db, "answers", "DESC")} LIMIT 1`,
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

  /** Show a new question, or recover a previously completed request (A17). */
  askQuestion(learnerId: string, turn: ChatTurn): ChatResult {
    return askQuestion(this.db, this, learnerId, turn);
  }

  /** Mark the answer to the last question in code and save the mark (#744). */
  recordMark(learnerId: string, question: QuestionSpec, answer: CodeAnswer): ChatMarkOutcome {
    return recordChatMark(this.db, this, learnerId, question, answer);
  }

  answers(learnerId: string): LoggedAnswer[] {
    return this.db
      .prepare(
        `SELECT q.prompt AS question, answers.response AS answer, answers.created_at AS at
         FROM answers JOIN questions q ON q.id = answers.question_id
         WHERE answers.learner_id = ? ORDER BY ${historyOrder(this.db, "answers", "ASC")}`,
      )
      .all(learnerId) as unknown as LoggedAnswer[];
  }

  notes(learnerId: string): LoggedNote[] {
    return this.db
      .prepare(
        `SELECT body AS note, created_at AS at FROM notes WHERE learner_id = ?
         ORDER BY ${historyOrder(this.db, "notes", "ASC")}`,
      )
      .all(learnerId) as unknown as LoggedNote[];
  }

  /**
   * Deletes everything held about the learner (ADR-0006, ADR-0069, ADR-0149).
   * Every connection runs with `secure_delete = ON`, so SQLite overwrites the
   * deleted rows' content as it removes them; the file is not rebuilt. The
   * write-ahead log is then checkpointed and truncated, so no older copy of the
   * rows stays in the log (#252).
   *
   * Not covered: backups, exports and uploaded originals made before the delete,
   * which stay as they are, and free pages left by a version that ran before
   * secure deletion was turned on (#548). Can't run inside a transaction. If
   * another connection holds a read open, the rows are still deleted but the log
   * can't be emptied yet: this throws, and retrying with the same ID once readers
   * have finished completes the clean-up.
   */
  deleteLearner(learnerId: string): void {
    if (this.db.isTransaction) throw new Error("Cannot delete a learner inside a transaction");
    this.db.prepare("DELETE FROM learners WHERE id = ?").run(learnerId);
    const checkpoint = this.db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
    if (checkpoint?.busy !== 0)
      throw new Error(
        "Learner deleted but log checkpoint blocked. Close readers and retry deletion.",
      );
  }
}
