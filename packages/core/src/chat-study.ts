// The study loop for chat hosts, where the server cannot call the model
// (ADR-0125, ADR-0143). The chat model writes and marks each question; core
// stores the attempt, updates the beliefs and picks the next item.

import type { DatabaseSync } from "node:sqlite";
import { ChatStopRule, type StopSuggestion } from "./chat-stop.js";
import { PracticeConflict, PracticeStore } from "./db/practice-store.js";
import { utcNow, uuidv7 } from "./db/ids.js";
import { TutorLog } from "./db/tutor-log.js";
import { Fsrs } from "./model/fsrs.js";
import { chanceCorrect } from "./model/irt.js";
import { nextPlacementItem, recordPlacementAnswer, startPlacement } from "./model/placement.js";
import type { Item } from "./map/types.js";
import { containsMarkingField } from "./queue/visible.js";
import { pickPracticeItem, practiceBeliefs, practiceCourse } from "./selector/practice-pick.js";
import type { Candidate } from "./selector/score.js";
import { practiceSnapshot } from "./practice.js";
import type { StudentData } from "./store/store.js";
import type { Tunables } from "./tunables/tunables.js";

type Sourced = Item & Required<Pick<Item, "source" | "sourceQuote">>;
function sourced(item: Item): item is Sourced {
  return Boolean(
    item.label.trim() &&
    item.source?.fileName.trim() &&
    item.source.pages.length &&
    item.sourceQuote?.trim() &&
    !containsMarkingField(item.sourceQuote) &&
    !containsMarkingField(item.label),
  );
}

/** The chat model's mark for the answer to the last brief. */
export interface ChatMark {
  /** The question as the learner saw it. */
  question: string;
  /** The learner's answer, as they gave it. */
  answer: string;
  /** Share of the marks earned, 0 to 1. */
  score: number;
  /** The chat model's confidence in its mark, 0 to 1. */
  markingConfidence: number;
  feedback: string;
}

/** What happened to the last brief, if anything. */
export type ChatOutcome = { marked: ChatMark } | { skipped: true } | { endPlacement: true };

/** What the chat model needs to write the next question. */
export type ChatBrief =
  | { done: true }
  | {
      done: false;
      topic: string;
      subtopic?: string;
      /** True for an item never taught: teach it briefly from the passage first. */
      lesson: boolean;
      /**
       * True during the placement test (ADR-0147): ask without teaching first,
       * to find out what the learner already knows.
       */
      placement: boolean;
      sourceQuote: string;
      fileName: string;
      pages: number[];
      /** Set when the session stop rule suggests stopping (ADR-0054). */
      stopSuggestion?: StopSuggestion;
    };

/** An answer the learner gave before, outside the app, with its mark. */
export interface PastAttempt extends ChatMark {
  itemId: string;
  /** The day it was answered, YYYY-MM-DD. */
  answeredOn: string;
}

/** One item's standing, for the learner to see. */
export interface TopicProgress {
  topic: string;
  attempts: number;
  /** Estimated chance of a fully right answer now, 0 to 1 (ability times recall). */
  chanceNow: number;
  /** Whether the item counts as learned (C43). */
  learned: boolean;
}

/**
 * Opens the chat study loop for the local learner. The course comes from
 * `load`; attempts go to SQLite through the practice store (ADR-0133), so the
 * web app and chat share one history.
 */
export async function openChatStudy(
  db: DatabaseSync,
  tunables: Tunables,
  load: () => Promise<StudentData | null>,
  /** Tagged past papers' item shares, for exam weights (ADR-0059). */
  papers: () => Promise<Record<string, number>[]> = async () => [],
) {
  async function course() {
    const data = await load();
    if (!data) return undefined;
    const items = data.map.items.filter(sourced);
    if (new Set(items.map((i) => i.id)).size !== items.length) throw new PracticeConflict();
    const log = new TutorLog(db);
    const learner = log.localLearner();
    const digest = practiceSnapshot(data);
    const store = new PracticeStore(db, learner, digest);
    const row = db
      .prepare(
        `SELECT exam_date FROM exam_dates WHERE learner_id = ? AND course_digest = ?
         ORDER BY created_at DESC, id DESC LIMIT 1`,
      )
      .get(learner, digest);
    const examDate = typeof row?.exam_date === "string" ? row.exam_date : data.learner.examDate;
    const studentTunables = tunables.forStudent(data.learner.tunableOverrides);
    return {
      digest,
      examDate,
      data,
      items,
      log,
      learner,
      store,
      tunables: studentTunables,
      stop: new ChatStopRule(db, learner, digest, studentTunables),
    };
  }

  type Course = NonNullable<Awaited<ReturnType<typeof course>>>;
  /**
   * The next placement item, while the placement test runs (ADR-0147): before
   * any taught turn, until it reaches its length (C6) or the learner ends it.
   * Imported work counts as answers already given.
   */
  function placementNext(c: Course, history: ReturnType<PracticeStore["history"]>, skip?: string) {
    if (history.some((h) => !h.kind)) return undefined;
    const ended = db
      .prepare("SELECT 1 FROM placement_ends WHERE learner_id = ? AND course_digest = ? LIMIT 1")
      .get(c.learner, c.digest);
    if (ended) return undefined;
    const map = {
      items: c.items.filter((i) => i.id !== skip),
      edges: c.data.map.edges,
    };
    const discrimination = c.tunables.number("C13");
    let state = startPlacement(map, c.tunables);
    for (const turn of history) {
      if (!state.abilities.has(turn.itemId)) continue;
      state = recordPlacementAnswer(
        state,
        turn.itemId,
        { difficulty: turn.question.difficulty ?? 0, discrimination, guessing: 0 },
        turn.score,
      );
    }
    const id = nextPlacementItem(map, state, c.tunables);
    return id ? c.items.find((i) => i.id === id) : undefined;
  }

  return {
    /**
     * Saves the mark for the pending brief, or records that it was skipped,
     * then returns the next brief. With no outcome, a pending brief is
     * returned again, and a new session starts unless the learner carries on.
     * With `carryOn`, the learner keeps going after a suggestion to stop, and
     * that reason is not suggested again until it clears and comes back.
     */
    async next(
      outcome?: ChatOutcome,
      now = new Date(),
      carryOn = false,
    ): Promise<ChatBrief | { noCourse: true }> {
      const c = await course();
      if (!c) return { noCourse: true };
      if (carryOn) c.stop.carryOn();
      else if (!outcome) c.stop.start(now);
      let pending = c.store.pending();
      let skippedItem: string | undefined;
      let marked = false;
      if (outcome && "endPlacement" in outcome) {
        if (pending?.placement) {
          c.stop.skipped(pending.token);
          c.store.skip(pending.token);
          pending = undefined;
        }
        const now = utcNow();
        db.prepare(
          `INSERT INTO placement_ends (id, learner_id, course_digest, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        ).run(uuidv7(), c.learner, c.digest, now, now);
      } else if (outcome && "skipped" in outcome) {
        if (!pending) throw new PracticeConflict("No question is waiting to be skipped");
        skippedItem = pending.spec.itemIds[0]!;
        c.stop.skipped(pending.token);
        c.store.skip(pending.token);
        c.log.addNote(c.learner, "Skipped a question in chat.", skippedItem);
        pending = undefined;
      } else if (outcome) {
        const mark = outcome.marked;
        if (!pending) throw new PracticeConflict("No question is waiting for an answer");
        if (!mark.answer.trim() || !mark.question.trim()) throw new PracticeConflict();
        const publishedAt = c.store.publishedAt(pending.token)!;
        const elapsed = Math.max(0, now.getTime() - publishedAt.getTime());
        const itemId = pending.spec.itemIds[0]!;
        c.store.save(pending.token, mark.answer, elapsed, {
          parts: [
            {
              itemId,
              score: mark.score,
              markingConfidence: mark.markingConfidence,
              feedback: mark.feedback.trim() || "Marked in chat.",
            },
          ],
        });
        // Keep the wording the learner saw beside the brief it came from.
        c.log.addAnswer(c.learner, mark.question, mark.answer, "free-text");
        c.stop.answered(pending.token, mark.score, now);
        marked = true;
        pending = undefined;
      }
      if (!pending) {
        const history = c.store.history();
        const placementItem = placementNext(c, history, skippedItem);
        if (placementItem) {
          pending = c.store.publish(
            {
              version: 1,
              format: "free-text",
              answerType: "text",
              prompt: `Write one short question to check whether the learner already knows: ${placementItem.label}`,
              itemIds: [placementItem.id],
              rubric: [
                {
                  itemId: placementItem.id,
                  marks: 1,
                  criteria: placementItem.sourceQuote,
                },
              ],
            },
            0,
            history.length,
            "placement",
          );
        }
      }
      let stopSuggestion: StopSuggestion | undefined;
      if (!pending) {
        const history = c.store.history();
        let candidates: readonly Candidate[] = [];
        const examDate = c.examDate ? new Date(`${c.examDate}T09:00:00Z`) : undefined;
        const pick = pickPracticeItem({
          items: c.items,
          edges: c.data.map.edges,
          history,
          tunables: c.tunables,
          now,
          ...(examDate ? { examDate } : {}),
          ...(skippedItem ? { exclude: skippedItem } : {}),
          papers: await papers(),
          log: (entry) => (candidates = entry.candidates),
        });
        if (!pick) return { done: true };
        const item = c.items.find((i) => i.id === pick.itemId)!;
        // The brief is the stored question: the chat model words it. Difficulty
        // starts at the reference of ADR-0142.
        pending = c.store.publish(
          {
            version: 1,
            format: "free-text",
            answerType: "text",
            prompt: `Write one question on: ${item.label}`,
            itemIds: [item.id],
            rubric: [{ itemId: item.id, marks: 1, criteria: item.sourceQuote }],
          },
          0,
          history.length,
        );
        c.stop.predict(pending.token, pick, now);
        // After each marked answer, the session stop rule may suggest stopping.
        if (marked) stopSuggestion = c.stop.check(candidates, now, examDate);
      }
      const item = c.items.find((i) => i.id === pending!.spec.itemIds[0])!;
      const placement = Boolean(pending.placement);
      // Taught once a turn with a lesson has been answered (ADR-0147).
      const taught = c.store.history().some((h) => h.itemId === item.id && !h.kind);
      return {
        done: false,
        lesson: !placement && !taught,
        placement,
        topic: item.label,
        ...(item.subtopic ? { subtopic: item.subtopic } : {}),
        sourceQuote: item.sourceQuote,
        fileName: item.source.fileName,
        pages: item.source.pages,
        ...(stopSuggestion ? { stopSuggestion } : {}),
      };
    },

    /** The course items an imported answer can be matched to. */
    async topics() {
      const c = await course();
      if (!c) return undefined;
      return c.items.map((item) => ({
        id: item.id,
        label: item.label,
        ...(item.subtopic ? { subtopic: item.subtopic } : {}),
      }));
    },

    /**
     * Stores an answer marked before, outside the app, as a completed turn
     * (ADR-0145). A pending brief stays as it is.
     */
    async recordPast(past: PastAttempt, now = new Date()): Promise<boolean> {
      const c = await course();
      if (!c) return false;
      const item = c.items.find((i) => i.id === past.itemId);
      if (!item) throw new PracticeConflict(`Unknown item: ${past.itemId}`);
      if (!past.answer.trim() || !past.question.trim())
        throw new PracticeConflict("Expected the question and the answer");
      if (!/^\d{4}-\d{2}-\d{2}$/u.test(past.answeredOn))
        throw new PracticeConflict("Expected the date answered as YYYY-MM-DD");
      const answeredAt = new Date(`${past.answeredOn}T00:00:00Z`);
      if (Number.isNaN(answeredAt.getTime()) || answeredAt.getTime() > now.getTime())
        throw new PracticeConflict("The date answered must be a real day, not in the future");
      c.store.record(
        {
          version: 1,
          format: "free-text",
          answerType: "text",
          prompt: past.question,
          itemIds: [item.id],
          rubric: [{ itemId: item.id, marks: 1, criteria: item.sourceQuote }],
        },
        0,
        past.answer,
        {
          parts: [
            {
              itemId: item.id,
              score: past.score,
              markingConfidence: past.markingConfidence,
              feedback: past.feedback.trim() || "Imported past work.",
            },
          ],
        },
        answeredAt,
      );
      return true;
    },

    /** Records the exam date (YYYY-MM-DD) for this course. */
    async setExamDate(date: string): Promise<boolean> {
      const c = await course();
      if (!c) return false;
      if (!/^\d{4}-\d{2}-\d{2}$/u.test(date) || Number.isNaN(Date.parse(date)))
        throw new PracticeConflict("Expected a date as YYYY-MM-DD");
      const now = utcNow();
      db.prepare(
        `INSERT INTO exam_dates (id, learner_id, course_digest, exam_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(uuidv7(), c.learner, c.digest, date, now, now);
      return true;
    },

    /** Each item's standing from the stored history, weakest first. */
    async progress(now = new Date()) {
      const c = await course();
      if (!c) return undefined;
      const history = c.store.history();
      const beliefs = practiceBeliefs(practiceCourse(c.items, []), history, c.tunables);
      const fsrs = Fsrs.fromTunables(c.tunables);
      const discrimination = c.tunables.number("C13");
      const topics: TopicProgress[] = c.items.map((item) => {
        const b = beliefs.get(item.id)!;
        const ability = chanceCorrect(b.ability.mean, {
          difficulty: 0,
          discrimination,
          guessing: 0,
        });
        const recall = b.memory ? fsrs.recallAt(b.memory, now) : 1;
        return {
          topic: item.label,
          attempts: history.filter((h) => h.itemId === item.id).length,
          chanceNow: ability * recall,
          learned: Boolean(b.memory),
        };
      });
      return {
        examDate: c.examDate ?? null,
        answered: history.length,
        topics: topics.sort((a, b) => a.chanceNow - b.chanceNow),
      };
    },
  };
}
