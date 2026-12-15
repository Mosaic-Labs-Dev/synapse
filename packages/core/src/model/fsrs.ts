import type { FsrsState } from "../learner/types.js";
import { NotImplementedError } from "../not-implemented.js";
import type { Tunables } from "../tunables/tunables.js";

/**
 * Updates an item's FSRS memory state after a review (B6, B7).
 *
 * TODO(#7): implement the FSRS update with weights from tunable B6, and
 * recall probability on a given date, with the exam date optional (ADR-0045).
 */
export function reviewFsrs(
  _state: FsrsState | undefined,
  _grade: "again" | "hard" | "good" | "easy",
  _reviewedAt: Date,
  _tunables: Tunables,
): FsrsState {
  throw new NotImplementedError("FSRS scheduling", 7);
}
