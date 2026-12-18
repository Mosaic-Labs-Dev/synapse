// Turns one marked item into an FSRS review, or defers it (ADR-0077, B24).
// Good only for clear unaided recall; Again only for clear failure; anything
// else is deferred with its reason and leaves the memory untouched. A missing
// flag is never read as "no help" or "no guess". The grading and the
// deferrals are team judgement, unverified, pending #209.

import type { FsrsState } from "../learner/types.js";
import type { Fsrs } from "./fsrs.js";

/** What the attempt shows about one item. Every field is optional: unknown stays unknown. */
export interface ReviewEvidence {
  /** The item's rubric-part mark, 0 to 1. Absent when it was not marked. */
  mark?: number;
  /** The learner disputes the mark (ADR-0039, #146). */
  contested?: boolean;
  /** A separate retrieval verdict (#244): recalled, failed, or unclear. */
  retrieval?: "recalled" | "failed" | "unclear";
  /** Whether help was given before the answer. Absent means not recorded. */
  help?: "none" | "given";
  /** Whether the response was a guess. Absent means not recorded. */
  guessed?: boolean;
}

export type DeferralReason =
  | "missing-mark"
  | "contested-mark"
  | "guess"
  | "aided-success"
  | "help-unknown"
  | "no-retrieval-verdict"
  | "ambiguous";

export type ReviewVerdict =
  { kind: "graded"; grade: "good" | "again" } | { kind: "deferred"; reason: DeferralReason };

export function gradeReview(e: ReviewEvidence): ReviewVerdict {
  // A failed retrieval established on its own counts, even after help or a guess.
  if (e.retrieval === "failed") return { kind: "graded", grade: "again" };
  if (e.mark === undefined) return { kind: "deferred", reason: "missing-mark" };
  if (e.contested) return { kind: "deferred", reason: "contested-mark" };
  if (e.guessed === true) return { kind: "deferred", reason: "guess" };
  if (e.retrieval === undefined) return { kind: "deferred", reason: "no-retrieval-verdict" };
  if (e.retrieval === "unclear") return { kind: "deferred", reason: "ambiguous" };
  if (e.help === "given") return { kind: "deferred", reason: "aided-success" };
  if (e.help === undefined) return { kind: "deferred", reason: "help-unknown" };
  return { kind: "graded", grade: "good" };
}

export type ReviewOutcome =
  | { kind: "reviewed"; state: FsrsState }
  /** Graded Again with no memory yet: nothing starts (C43). */
  | { kind: "no-memory" }
  | { kind: "deferred"; reason: DeferralReason; state: FsrsState | undefined };

/**
 * One live or replayed update. A memory starts at the first clear unaided
 * recall (C43, TBD, #205); an Again before then starts none. `retention` only
 * sets `due` (B7, #284).
 */
export function applyReview(
  fsrs: Fsrs,
  state: FsrsState | undefined,
  evidence: ReviewEvidence,
  at: Date,
  retention: number,
): ReviewOutcome {
  const verdict = gradeReview(evidence);
  if (verdict.kind === "deferred") return { ...verdict, state };
  if (!state && verdict.grade === "again") return { kind: "no-memory" };
  return { kind: "reviewed", state: fsrs.review(state, verdict.grade, at, retention) };
}

/** One attempt's evidence for one item, in the order it was answered. */
export interface ReviewTurn {
  itemId: string;
  answeredAt: Date;
  evidence: ReviewEvidence;
}

export interface ReplayedMemory {
  states: Map<string, FsrsState>;
  deferrals: { itemId: string; reason: DeferralReason; observedAt: Date }[];
}

/** Rebuilds every item's memory from its attempts, in the order given. */
export function replayMemory(
  fsrs: Fsrs,
  turns: readonly ReviewTurn[],
  retention: number,
): ReplayedMemory {
  const states = new Map<string, FsrsState>();
  const deferrals: ReplayedMemory["deferrals"] = [];
  for (const turn of turns) {
    const out = applyReview(
      fsrs,
      states.get(turn.itemId),
      turn.evidence,
      turn.answeredAt,
      retention,
    );
    if (out.kind === "reviewed") states.set(turn.itemId, out.state);
    else if (out.kind === "deferred")
      deferrals.push({ itemId: turn.itemId, reason: out.reason, observedAt: turn.answeredAt });
  }
  return { states, deferrals };
}
