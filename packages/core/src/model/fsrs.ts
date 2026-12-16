// Forgetting per item with FSRS-6 (ADR-0010, ADR-0045, ADR-0051; tunables B6, B7).
//
// This is the memory model from py-fsrs v6.3.4, without its learning steps,
// card states or interval fuzz: in FSRS-6 the stability and difficulty
// updates are the same in every card state, and Vanilla doesn't schedule by
// fixed steps. Source:
// https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py

import type { FsrsState } from "../learner/types.js";
import type { Tunables } from "../tunables/tunables.js";

/** How an answer is graded for FSRS: again (forgot) to easy. */
export type Grade = "again" | "hard" | "good" | "easy";

const RATING: Record<Grade, number> = { again: 1, hard: 2, good: 3, easy: 4 };

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const STABILITY_MIN = 0.001;
const MIN_DIFFICULTY = 1;
const MAX_DIFFICULTY = 10;
/** py-fsrs's default longest interval, in days. */
const MAXIMUM_INTERVAL_DAYS = 36500;

/** py-fsrs's per-weight bounds. Weights fitted to a student must stay inside them. */
const LOWER_BOUNDS = [
  STABILITY_MIN,
  STABILITY_MIN,
  STABILITY_MIN,
  STABILITY_MIN,
  1.0,
  0.001,
  0.001,
  0.001,
  0.0,
  0.0,
  0.001,
  0.001,
  0.001,
  0.001,
  0.0,
  0.0,
  1.0,
  0.0,
  0.0,
  0.0,
  0.1,
];
const UPPER_BOUNDS = [
  100, 100, 100, 100, 10.0, 4.0, 4.0, 0.75, 4.5, 0.8, 3.5, 5.0, 0.25, 0.9, 4.0, 1.0, 6.0, 2.0, 2.0,
  0.8, 0.8,
];

export class InvalidFsrsWeightsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidFsrsWeightsError";
  }
}

/**
 * The FSRS-6 memory model for one set of weights. Build it once per student
 * (weights come from B6, re-fitted per student) and reuse it: the simulator
 * calls these functions many times per pick.
 */
export class Fsrs {
  readonly weights: readonly number[];
  private readonly decay: number;
  private readonly factor: number;

  constructor(weights: readonly number[]) {
    if (weights.length !== LOWER_BOUNDS.length) {
      throw new InvalidFsrsWeightsError(
        `Expected ${LOWER_BOUNDS.length} FSRS weights, got ${weights.length}`,
      );
    }
    weights.forEach((w, i) => {
      if (!(w >= LOWER_BOUNDS[i]! && w <= UPPER_BOUNDS[i]!)) {
        throw new InvalidFsrsWeightsError(
          `FSRS weight ${i} = ${w} is outside [${LOWER_BOUNDS[i]}, ${UPPER_BOUNDS[i]}]`,
        );
      }
    });
    this.weights = [...weights];
    this.decay = -weights[20]!;
    // Chosen so that recall is 0.9 when elapsed days equal the stability.
    this.factor = 0.9 ** (1 / this.decay) - 1;
  }

  /** The model with this student's B6 weights. */
  static fromTunables(tunables: Tunables): Fsrs {
    return new Fsrs(tunables.get<number[]>("B6"));
  }

  /**
   * Chance of recall after `elapsedDays` with the given stability (FSRS-6
   * power forgetting curve). Takes fractional days, so the planner gets a
   * smooth curve; py-fsrs rounds down to whole days.
   */
  recall(stability: number, elapsedDays: number): number {
    return (1 + (this.factor * Math.max(0, elapsedDays)) / stability) ** this.decay;
  }

  /** Chance the item is recalled at `at`. 0 if it has never been reviewed. */
  recallAt(state: FsrsState | undefined, at: Date): number {
    if (!state?.lastReview) return 0;
    return this.recall(state.stability, daysBetween(new Date(state.lastReview), at));
  }

  /**
   * The memory after a review graded `grade` at `reviewedAt`. Same-day
   * repeats (under one whole day since the last review) use FSRS-6's
   * short-term formula, as ADR-0051 says.
   *
   * `due` uses `targetRetention`. Vanilla doesn't schedule to a fixed
   * retention (B7), so the planner should pass its own value; the default is
   * the B7 placeholder the caller supplies.
   */
  review(
    state: FsrsState | undefined,
    grade: Grade,
    reviewedAt: Date,
    targetRetention: number,
  ): FsrsState {
    const rating = RATING[grade];
    let stability: number;
    let difficulty: number;

    if (!state?.lastReview) {
      stability = this.initialStability(rating);
      difficulty = this.clampDifficulty(this.initialDifficulty(rating));
    } else {
      // Whole days, as py-fsrs counts them.
      const elapsedDays = Math.floor(daysBetween(new Date(state.lastReview), reviewedAt));
      if (elapsedDays < 1) {
        stability = this.shortTermStability(state.stability, rating);
      } else {
        const retrievability = this.recall(state.stability, elapsedDays);
        stability = this.nextStability(state.difficulty, state.stability, retrievability, rating);
      }
      difficulty = this.nextDifficulty(state.difficulty, rating);
    }

    const intervalDays = this.nextIntervalDays(stability, targetRetention);
    return {
      stability,
      difficulty,
      lastReview: reviewedAt.toISOString(),
      due: new Date(reviewedAt.getTime() + intervalDays * MS_PER_DAY).toISOString(),
    };
  }

  /** Whole days until recall falls to `targetRetention`, at least 1. */
  nextIntervalDays(stability: number, targetRetention: number): number {
    const interval = (stability / this.factor) * (targetRetention ** (1 / this.decay) - 1);
    return Math.min(Math.max(Math.round(interval), 1), MAXIMUM_INTERVAL_DAYS);
  }

  private initialStability(rating: number): number {
    return Math.max(this.weights[rating - 1]!, STABILITY_MIN);
  }

  private initialDifficulty(rating: number): number {
    const w = this.weights;
    return w[4]! - Math.exp(w[5]! * (rating - 1)) + 1;
  }

  private clampDifficulty(difficulty: number): number {
    return Math.min(Math.max(difficulty, MIN_DIFFICULTY), MAX_DIFFICULTY);
  }

  private shortTermStability(stability: number, rating: number): number {
    const w = this.weights;
    let increase = Math.exp(w[17]! * (rating - 3 + w[18]!)) * stability ** -w[19]!;
    // A pass never lowers stability.
    if (rating > 1) increase = Math.max(increase, 1);
    return Math.max(stability * increase, STABILITY_MIN);
  }

  private nextDifficulty(difficulty: number, rating: number): number {
    const w = this.weights;
    const delta = -(w[6]! * (rating - 3));
    const damped = difficulty + ((10 - difficulty) * delta) / 9;
    const easyTarget = this.initialDifficulty(4);
    return this.clampDifficulty(w[7]! * easyTarget + (1 - w[7]!) * damped);
  }

  private nextStability(
    difficulty: number,
    stability: number,
    retrievability: number,
    rating: number,
  ): number {
    const w = this.weights;
    let next: number;
    if (rating === 1) {
      const longTerm =
        w[11]! *
        difficulty ** -w[12]! *
        ((stability + 1) ** w[13]! - 1) *
        Math.exp((1 - retrievability) * w[14]!);
      const shortTerm = stability / Math.exp(w[17]! * w[18]!);
      next = Math.min(longTerm, shortTerm);
    } else {
      const hardPenalty = rating === 2 ? w[15]! : 1;
      const easyBonus = rating === 4 ? w[16]! : 1;
      next =
        stability *
        (1 +
          Math.exp(w[8]!) *
            (11 - difficulty) *
            stability ** -w[9]! *
            (Math.exp((1 - retrievability) * w[10]!) - 1) *
            hardPenalty *
            easyBonus);
    }
    return Math.max(next, STABILITY_MIN);
  }
}

function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MS_PER_DAY;
}

/**
 * Updates an item's FSRS memory state after a review (B6, B7).
 * Convenience wrapper; build an `Fsrs` once when calling this in a loop.
 */
export function reviewFsrs(
  state: FsrsState | undefined,
  grade: Grade,
  reviewedAt: Date,
  tunables: Tunables,
): FsrsState {
  return Fsrs.fromTunables(tunables).review(state, grade, reviewedAt, tunables.number("B7"));
}

/**
 * Chance an item is recalled on `date`, such as the exam date (ADR-0045).
 * Works with or without an exam: pass today's date for recall now.
 */
export function recallOn(state: FsrsState | undefined, date: Date, tunables: Tunables): number {
  return Fsrs.fromTunables(tunables).recallAt(state, date);
}
