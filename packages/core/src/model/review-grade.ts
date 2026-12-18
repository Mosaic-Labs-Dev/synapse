// Grades one marked attempt for an FSRS review (ADR-0077, B24). Only clear
// evidence moves memory. Everything else is deferred with a reason, and a
// deferred review leaves the memory untouched. No flag is ever inferred from
// its absence: a missing flag is "not known", not "no help" or "a guess".

/** What the marking and the answer tell us about retrieval, as supplied. */
export interface ReviewEvidence {
  /** A direct rubric established recalled or failed retrieval. Absent: not established. */
  retrieval?: "recalled" | "failed" | "slipped";
  /** The learner was helped (a hint or lesson) before answering. Absent: not known. */
  helped?: boolean;
  /** The response was a guess. Absent: not known. */
  guessed?: boolean;
  /** The learner contested the mark. */
  contested?: boolean;
  /** The step was done correctly with a wrong value from an earlier step (ADR-0159). */
  followedThrough?: boolean;
}

export type DeferralReason =
  | "no-retrieval-evidence"
  | "contested-mark"
  | "help-unknown"
  | "assisted-success"
  | "guessed-response"
  | "slip";

export type ReviewGrade =
  | { grade: "good" | "again"; deferred?: undefined }
  | { grade: undefined; deferred: DeferralReason };

/**
 * Good for clear unaided recall. Again for clear failure, including failure
 * despite help or a guess (one attempt is one review, so it counts once).
 * A slip (knew it, made an error) is no failure to recall, so it is deferred
 * (ADR-0159). Recalled with help not known is deferred too. Defer everything else.
 */
export function gradeReview(evidence: ReviewEvidence | undefined): ReviewGrade {
  if (evidence?.retrieval === "failed") return { grade: "again" };
  if (evidence?.retrieval === "slipped") return { grade: undefined, deferred: "slip" };
  if (evidence?.retrieval !== "recalled")
    return { grade: undefined, deferred: "no-retrieval-evidence" };
  if (evidence.contested) return { grade: undefined, deferred: "contested-mark" };
  // Unaided recall must be known, not assumed: a missing flag is not "no help".
  if (evidence.helped === undefined) return { grade: undefined, deferred: "help-unknown" };
  if (evidence.helped) return { grade: undefined, deferred: "assisted-success" };
  if (evidence.guessed) return { grade: undefined, deferred: "guessed-response" };
  return { grade: "good" };
}
