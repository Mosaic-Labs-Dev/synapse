// Per-item FSRS state in the SQLite store (ADR-0069, ADR-0077, #167). One
// learner's rows only. The rows are a cache of replaying the learner's
// attempts: `rebuild` replaces them from that replay.
import type { DatabaseSync } from "node:sqlite";
import type { FsrsState } from "../learner/types.js";
import type { Fsrs } from "../model/fsrs.js";
import {
  applyReview,
  replayMemory,
  type ReviewEvidence,
  type ReviewOutcome,
  type ReviewTurn,
} from "../model/review-grade.js";
import { utcNow, uuidv7 } from "./ids.js";

interface Row {
  item_id: string;
  stability: number;
  difficulty: number;
  last_review: string;
  due: string;
}

export class FsrsStates {
  constructor(private readonly db: DatabaseSync) {}

  /** The learner's stored memory for each item of the course. */
  load(learnerId: string, courseDigest: string): Map<string, FsrsState> {
    const rows = this.db
      .prepare(
        `SELECT item_id, stability, difficulty, last_review, due FROM fsrs_states
         WHERE learner_id = ? AND course_digest = ?`,
      )
      .all(learnerId, courseDigest) as unknown as Row[];
    return new Map(
      rows.map((r) => [
        r.item_id,
        { stability: r.stability, difficulty: r.difficulty, lastReview: r.last_review, due: r.due },
      ]),
    );
  }

  /**
   * Applies one item's review live. A graded review replaces the row; a
   * deferred one adds a deferral row and leaves the state row untouched.
   */
  review(
    learnerId: string,
    courseDigest: string,
    itemId: string,
    evidence: ReviewEvidence,
    at: Date,
    fsrs: Fsrs,
    retention: number,
  ): ReviewOutcome {
    const before = this.load(learnerId, courseDigest).get(itemId);
    const outcome = applyReview(fsrs, before, evidence, at, retention);
    if (outcome.kind === "reviewed") this.put(learnerId, courseDigest, itemId, outcome.state);
    else if (outcome.kind === "deferred")
      this.defer(learnerId, courseDigest, itemId, outcome.reason, at);
    return outcome;
  }

  /** Replaces the learner's state and deferrals for a course with a replay of these turns. */
  rebuild(
    learnerId: string,
    courseDigest: string,
    turns: readonly ReviewTurn[],
    fsrs: Fsrs,
    retention: number,
  ): Map<string, FsrsState> {
    const replay = replayMemory(fsrs, turns, retention);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const table of ["fsrs_states", "fsrs_deferrals"])
        this.db
          .prepare(`DELETE FROM ${table} WHERE learner_id = ? AND course_digest = ?`)
          .run(learnerId, courseDigest);
      for (const [itemId, state] of replay.states) this.put(learnerId, courseDigest, itemId, state);
      for (const d of replay.deferrals)
        this.defer(learnerId, courseDigest, d.itemId, d.reason, d.observedAt);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
    return replay.states;
  }

  /** The recorded deferrals for one item, oldest first. */
  deferrals(learnerId: string, courseDigest: string, itemId: string) {
    return this.db
      .prepare(
        `SELECT reason, observed_at AS observedAt FROM fsrs_deferrals
         WHERE learner_id = ? AND course_digest = ? AND item_id = ?
         ORDER BY observed_at, id`,
      )
      .all(learnerId, courseDigest, itemId) as unknown as { reason: string; observedAt: string }[];
  }

  private put(learnerId: string, courseDigest: string, itemId: string, s: FsrsState): void {
    if (!s.lastReview) throw new Error("A stored FSRS state needs a last review time");
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO fsrs_states
           (id, learner_id, course_digest, item_id, stability, difficulty, last_review, due,
            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (learner_id, course_digest, item_id) DO UPDATE SET
           stability = excluded.stability, difficulty = excluded.difficulty,
           last_review = excluded.last_review, due = excluded.due,
           updated_at = excluded.updated_at`,
      )
      .run(
        uuidv7(),
        learnerId,
        courseDigest,
        itemId,
        s.stability,
        s.difficulty,
        s.lastReview,
        s.due,
        now,
        now,
      );
  }

  private defer(
    learnerId: string,
    courseDigest: string,
    itemId: string,
    reason: string,
    at: Date,
  ): void {
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO fsrs_deferrals
           (id, learner_id, course_digest, item_id, reason, observed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(uuidv7(), learnerId, courseDigest, itemId, reason, at.toISOString(), now, now);
  }
}
