// Questions, answers and notes from the chat tutor, in the SQLite store
// (ADR-0069). Every row carries the learner's ID and UTC times.

import { askQuestion, type ChatResult, type ChatTurn } from "./chat-turn.js";
import type { DatabaseSync } from "node:sqlite";
import type { QuestionFormat } from "../queue/types.js";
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
    const row = this.db.prepare("SELECT id FROM learners ORDER BY id LIMIT 1").get() as
      { id: string } | undefined;
    if (row) return row.id;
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
  private chatQuestionFilter(): string {
    const hasStudy = this.db
      .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'rubric_parts'")
      .get();
    if (!hasStudy) return "";
    return `AND source = 'chat'
      AND NOT EXISTS (SELECT 1 FROM rubric_parts r
        WHERE r.learner_id = questions.learner_id AND r.question_id = questions.id)
      AND NOT EXISTS (SELECT 1 FROM answers a
        WHERE a.learner_id = questions.learner_id AND a.question_id = questions.id
        AND a.session_id IS NOT NULL)`;
  }

  /** The chat question most recently shown, if any. */
  lastQuestion(learnerId: string): { id: string; prompt: string; format: QuestionFormat } | null {
    const row = this.db
      .prepare(
        `SELECT id, prompt, format FROM questions WHERE learner_id = ?
         ${this.chatQuestionFilter()} ORDER BY id DESC LIMIT 1`,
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
    // Keep the choice of question and the reply in one snapshot, including
    // when called inside a keyed chat turn.
    this.db.exec("SAVEPOINT chat_answer");
    try {
      const saved = this.saveChatAnswer(learnerId, questionPrompt, response, format);
      this.db.exec("RELEASE chat_answer");
      return saved;
    } catch (error) {
      this.db.exec("ROLLBACK TO chat_answer; RELEASE chat_answer");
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
         ${chatOnly} ORDER BY id DESC LIMIT 1`,
      )
      .get(learnerId, questionPrompt, format ?? null) as { id: string } | undefined;
    const questionId = known?.id ?? this.addQuestion(learnerId, questionPrompt, format);
    const previous = this.db
      .prepare(
        `SELECT question_id, response FROM answers WHERE learner_id = ?
         ${chatOnly ? "AND session_id IS NULL" : ""} ORDER BY id DESC LIMIT 1`,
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
