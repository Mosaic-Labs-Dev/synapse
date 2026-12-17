// Lesson reviews in the SQLite store (ADR-0069, #404). One learner's rows
// only. Stores why a lesson was dropped, and every pass too, so the
// reviewer's verdicts can be checked later.
import type { DatabaseSync } from "node:sqlite";
import { LessonReview } from "../questions/lesson-review.js";
import { utcNow, uuidv7 } from "./ids.js";

export interface StoredLessonReview {
  id: string;
  itemId: string;
  review: LessonReview;
  createdAt: string;
}

export class LessonReviews {
  constructor(private readonly db: DatabaseSync) {}

  /** Record one review and return its ID. */
  record(learnerId: string, itemId: string, review: LessonReview): string {
    const { verdict, problems } = LessonReview.parse(review);
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO lesson_reviews (id, learner_id, item_id, verdict, problems, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, learnerId, itemId, verdict, JSON.stringify(problems), now, now);
    return id;
  }

  /** The learner's reviews by time, optionally for one item. Order within one millisecond is unspecified. */
  list(learnerId: string, itemId?: string): StoredLessonReview[] {
    const rows = (
      itemId === undefined
        ? this.db
            .prepare("SELECT * FROM lesson_reviews WHERE learner_id = ? ORDER BY created_at, id")
            .all(learnerId)
        : this.db
            .prepare(
              "SELECT * FROM lesson_reviews WHERE learner_id = ? AND item_id = ? ORDER BY created_at, id",
            )
            .all(learnerId, itemId)
    ) as { id: string; item_id: string; verdict: string; problems: string; created_at: string }[];
    return rows.map((row) => ({
      id: row.id,
      itemId: row.item_id,
      review: LessonReview.parse({ verdict: row.verdict, problems: JSON.parse(row.problems) }),
      createdAt: row.created_at,
    }));
  }
}
