// Several exams in one plan (ADR-0056). Turns the student's exams into the
// terms the selector scores: each exam's date, its marks per item and how
// much it counts. The default importance comes from the tunables (C45).

import type { ItemId } from "../map/types.js";
import type { Tunables } from "../tunables/tunables.js";
import type { ExamTerm } from "./score.js";

/** One exam as the student or course gives it. */
export interface StudentExam {
  date: Date;
  /** How much this exam counts to the student. Defaults to C45. */
  importance?: number;
  /** Marks at stake per item on this exam. Leave out to use each item's own marks. */
  marks?: ReadonlyMap<ItemId, number>;
}

/**
 * The selector's exam terms, with the default importance (C45) filled in.
 * Exams whose date has passed are kept here; the selector drops them when
 * it scores (ADR-0056), so the same list can be reused across a session.
 */
export function examTerms(exams: readonly StudentExam[], tunables: Tunables): ExamTerm[] {
  const fallback = tunables.number("C45");
  return exams.map(({ date, importance, marks }) => {
    const v = importance ?? fallback;
    if (!Number.isFinite(v) || v < 0) {
      throw new RangeError(`Exam importance must be a number of 0 or more, got ${v}`);
    }
    if (Number.isNaN(date.getTime())) throw new RangeError("Exam date is not a valid date");
    return { date, importance: v, ...(marks ? { marks } : {}) };
  });
}
