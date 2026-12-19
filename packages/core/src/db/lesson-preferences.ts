// The learner's lesson richness (ADR-0033), saved per learner in SQLite.

import type { DatabaseSync } from "node:sqlite";
import { utcNow, uuidv7 } from "./ids.js";

export const LESSON_RICHNESS = ["quick", "visual", "full"] as const;
export type LessonRichness = (typeof LESSON_RICHNESS)[number];

/**
 * Used when the learner skips the question and has no saved choice (C75,
 * Proposed in ADR-0109, pending review in #471).
 */
export const DEFAULT_LESSON_RICHNESS: LessonRichness = "quick";

export interface LessonPreference {
  richness: LessonRichness;
  /** 'chosen' is the learner's own choice; 'default' is the skip fallback. */
  source: "chosen" | "default";
}

export function isLessonRichness(value: unknown): value is LessonRichness {
  return typeof value === "string" && (LESSON_RICHNESS as readonly string[]).includes(value);
}

export class LessonPreferences {
  constructor(private readonly db: DatabaseSync) {}

  get(learnerId: string): LessonPreference | undefined {
    const row = this.db
      .prepare("SELECT richness, source FROM lesson_preferences WHERE learner_id = ?")
      .get(learnerId);
    return row ? (row as unknown as LessonPreference) : undefined;
  }

  /** Saves the learner's own choice, replacing any earlier choice or fallback. */
  choose(learnerId: string, richness: LessonRichness): void {
    this.write(learnerId, richness, "chosen");
  }

  /**
   * Records the fallback for a skipped question. A saved choice or fallback is
   * kept as it is. Returns what is now saved.
   */
  skip(learnerId: string): LessonPreference {
    return (
      this.get(learnerId) ??
      (this.write(learnerId, DEFAULT_LESSON_RICHNESS, "default"),
      { richness: DEFAULT_LESSON_RICHNESS, source: "default" })
    );
  }

  /** The exam date given on first open, or undefined if none. */
  examDate(learnerId: string): string | undefined {
    const row = this.db
      .prepare("SELECT exam_date AS examDate FROM lesson_preferences WHERE learner_id = ?")
      .get(learnerId);
    return typeof row?.examDate === "string" ? row.examDate : undefined;
  }

  /** Saves the exam date. The learner must already have a preference row (see `skip`, `choose`). */
  setExamDate(learnerId: string, date: string): void {
    this.db
      .prepare("UPDATE lesson_preferences SET exam_date = ?, updated_at = ? WHERE learner_id = ?")
      .run(date, utcNow(), learnerId);
  }

  private write(learnerId: string, richness: LessonRichness, source: LessonPreference["source"]) {
    if (!isLessonRichness(richness)) throw new Error("Unknown lesson richness");
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO lesson_preferences (id, learner_id, richness, source, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (learner_id) DO UPDATE
           SET richness = excluded.richness, source = excluded.source, updated_at = excluded.updated_at`,
      )
      .run(uuidv7(), learnerId, richness, source, now, now);
  }
}
