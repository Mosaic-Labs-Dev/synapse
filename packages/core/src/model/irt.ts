// Ability per item: the IRT chance of a correct answer, and the Bayesian
// update after each answer (ADR-0010, ADR-0011, ADR-0071).

import type { Ability } from "../learner/types.js";
import type { Question } from "../queue/types.js";
import type { Tunables } from "../tunables/tunables.js";

/** Stored inputs suffice. Full queue records remain valid, including object literals. */
export type IrtQuestion = Pick<Question, "id" | "format" | "difficulty" | "options">;

/** What the IRT model needs to know about one question. */
export interface QuestionParams {
  /** Difficulty on the ability scale, in logits (C4). */
  difficulty: number;
  /** Discrimination (C13). */
  discrimination: number;
  /** Chance of a blind guess being right (A1): 1/k for k options, 0 for free text. */
  guessing: number;
}

/** Chance of a correct answer at ability `theta` (the 3PL model). */
export function chanceCorrect(theta: number, q: QuestionParams): number {
  const logistic = 1 / (1 + Math.exp(-q.discrimination * (theta - q.difficulty)));
  return q.guessing + (1 - q.guessing) * logistic;
}

/** The guessing floor for a question's format (A1). */
export function guessingFloor(question: Pick<Question, "format" | "options">): number {
  if (question.format === "multiple-choice") {
    const k = question.options?.length ?? 0;
    return k > 0 ? 1 / k : 0;
  }
  return 0;
}

/** The IRT parameters of a stored question, with discrimination from C13. */
export function questionParams(
  question: Question | IrtQuestion,
  tunables: Tunables,
): QuestionParams {
  if (question.difficulty === null) {
    throw new Error(`Question ${question.id} has no difficulty estimate yet (C4)`);
  }
  return {
    difficulty: question.difficulty,
    discrimination: tunables.number("C13"),
    guessing: guessingFloor(question),
  };
}

// The ability estimate is a normal distribution. We integrate over it on a
// fixed grid of points from -6 to +6 standard deviations, weighted by the
// normal density. 81 points is far more than the update needs to be exact to
// several decimal places, and still cheap.
const GRID_HALF_WIDTH = 6;
const GRID_POINTS = 81;
const GRID = Array.from({ length: GRID_POINTS }, (_, i) => {
  const z = -GRID_HALF_WIDTH + (2 * GRID_HALF_WIDTH * i) / (GRID_POINTS - 1);
  return { z, weight: Math.exp(-0.5 * z * z) };
});

/**
 * The chance of a correct answer averaged over our uncertainty about the
 * student's ability: what we expect before they answer.
 */
export function expectedChanceCorrect(ability: Ability, q: QuestionParams): number {
  if (ability.uncertainty === 0) return chanceCorrect(ability.mean, q);
  let total = 0;
  let norm = 0;
  for (const { z, weight } of GRID) {
    total += weight * chanceCorrect(ability.mean + ability.uncertainty * z, q);
    norm += weight;
  }
  return total / norm;
}

/**
 * Bayesian update of one ability after one marked answer (ADR-0071).
 *
 * `score` is the share of the marks earned, from 0 to 1. A partial score s
 * counts as s of a correct answer and 1 - s of a wrong one (C69).
 *
 * The exact posterior isn't normal, so we keep its mean and standard
 * deviation (moment matching, as in Glicko and TrueSkill). This only updates
 * what we believe; learning from the question is a separate step (ADR-0051).
 */
export function updateAbilityWith(prior: Ability, q: QuestionParams, score: number): Ability {
  if (!(score >= 0 && score <= 1)) throw new RangeError(`score must be in [0, 1], got ${score}`);
  if (prior.uncertainty === 0) return { ...prior };

  // Work in log space so long runs of answers can't underflow.
  const points = GRID.map(({ z, weight }) => {
    const theta = prior.mean + prior.uncertainty * z;
    const p = chanceCorrect(theta, q);
    const logLikelihood = score * Math.log(p) + (1 - score) * Math.log1p(-p);
    return { theta, logWeight: Math.log(weight) + logLikelihood };
  });
  const maxLog = Math.max(...points.map((pt) => pt.logWeight));

  let norm = 0;
  let sum = 0;
  let sumSquares = 0;
  for (const { theta, logWeight } of points) {
    const w = Math.exp(logWeight - maxLog);
    norm += w;
    sum += w * theta;
    sumSquares += w * theta * theta;
  }
  const mean = sum / norm;
  const variance = Math.max(sumSquares / norm - mean * mean, 0);
  return { mean, uncertainty: Math.sqrt(variance) };
}

/**
 * Updates the ability estimate and uncertainty for one item after a marked
 * answer (ADR-0010, ADR-0011, ADR-0071). `score` is the share of the item's
 * marks earned, from 0 to 1. For a question on several items, call this once
 * per rubric part with that part's score.
 *
 * The topic layer (B2) is not here yet: #59.
 */
export function updateAbility(
  prior: Ability,
  question: Question | IrtQuestion,
  score: number,
  tunables: Tunables,
): Ability {
  return updateAbilityWith(prior, questionParams(question, tunables), score);
}

/** Starting ability for every item: the middle of the IRT scale (A9, ADR-0057). */
export const STARTING_ABILITY_MEAN = 0;

/** A never-tested item's ability (A9, B1). */
export function startingAbility(tunables: Tunables): Ability {
  return { mean: STARTING_ABILITY_MEAN, uncertainty: tunables.number("B1") };
}
