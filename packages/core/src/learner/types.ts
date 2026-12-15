// The learner record: what we believe about one student (ADR-0010, ADR-0011).

import { z } from "zod";
import { ItemId } from "../map/types.js";

/**
 * Ability on one item, stored as an estimate and how unsure we are about it
 * (ADR-0011). Units are the IRT ability scale; the update rule is #6.
 */
export const Ability = z.object({
  mean: z.number(),
  /** Standard deviation of the estimate. Untested items start high (B1). */
  uncertainty: z.number().nonnegative(),
});
export type Ability = z.infer<typeof Ability>;

/**
 * FSRS memory state for one item (B6). The fields follow py-fsrs's Card;
 * the scheduler itself is #7.
 */
export const FsrsState = z.object({
  /** Days until recall probability falls to the target retention. */
  stability: z.number().nonnegative(),
  /** FSRS difficulty, from 1 to 10. */
  difficulty: z.number().min(1).max(10),
  /** ISO time of the last review, or null if never reviewed. */
  lastReview: z.string().datetime().nullable(),
  /** ISO time the item is next due. */
  due: z.string().datetime(),
});
export type FsrsState = z.infer<typeof FsrsState>;

/** One per-student value for a tunable, with when it was set. */
export const OverrideValue = z.object({
  value: z.unknown(),
  /** ISO time the value was set. */
  setAt: z.string().datetime(),
  note: z.string().optional(),
});
export type OverrideValue = z.infer<typeof OverrideValue>;

/**
 * Per-student values for one tunable (ADR-0048, Proposed).
 * `learned` comes from the student's own data; `manual` is set by hand or
 * through the MCP tool. They are kept apart so a manual change never silently
 * replaces a learned value: manual wins while set, and clearing it falls back
 * to the learned value.
 */
export const TunableOverride = z.object({
  learned: OverrideValue.optional(),
  manual: OverrideValue.optional(),
});
export type TunableOverride = z.infer<typeof TunableOverride>;

export const LearnerRecord = z.object({
  studentId: z.string().min(1),
  /** Optional exam date (ADR-0045), as an ISO date. */
  examDate: z.string().date().optional(),
  abilities: z.record(ItemId, Ability),
  fsrs: z.record(ItemId, FsrsState),
  /** Keyed by tunable ID, such as "B7". */
  tunableOverrides: z.record(z.string(), TunableOverride),
  /**
   * Answers the student gave in chat, as the tutor recorded them. A plain log
   * for now; marking and ability updates (#6) will read it later.
   */
  answerLog: z
    .array(z.object({ at: z.string().datetime(), question: z.string(), answer: z.string() }))
    .default([]),
  /** The question the tutor last showed, so an answer can be saved against it. */
  lastQuestion: z.string().nullable().default(null),
  /** One-line notes the tutor saved about what the student knows or is missing. */
  tutorNotes: z.array(z.object({ at: z.string().datetime(), note: z.string() })).default([]),
});
export type LearnerRecord = z.infer<typeof LearnerRecord>;

export function emptyLearnerRecord(studentId: string): LearnerRecord {
  return {
    studentId,
    abilities: {},
    fsrs: {},
    tunableOverrides: {},
    answerLog: [],
    tutorNotes: [],
    lastQuestion: null,
  };
}
