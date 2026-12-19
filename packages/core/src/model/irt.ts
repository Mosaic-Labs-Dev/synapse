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
// normal density (ADR-0071).
const GRID_HALF_WIDTH = 6;
const GRID_POINTS = 81;
const GRID = Array.from({ length: GRID_POINTS }, (_, i) => {
  const z = -GRID_HALF_WIDTH + (2 * GRID_HALF_WIDTH * i) / (GRID_POINTS - 1);
  const logWeight = -0.5 * z * z;
  return { z, weight: Math.exp(logWeight), logWeight };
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

// C69 up to terms common to the grid (see README.md). Use only non-positive
// exponents. Taking logs of chanceCorrect would lose either tail to rounding.
function logLikelihood(x: number, linear: number, guessing: number, score: number): number {
  const e = Math.exp(-Math.abs(x));
  if (x >= 0) {
    return score * Math.log1p(guessing * e) - (1 - score) * linear - Math.log1p(e);
  }
  const logNumerator = guessing === 0 ? linear : Math.log(guessing + e);
  return score * logNumerator - Math.log1p(e);
}

/**
 * Bayesian update of one ability after one marked answer (ADR-0071).
 *
 * `score` is the share of the marks earned, from 0 to 1. A partial score s
 * counts as s of a correct answer and 1 - s of a wrong one (C69).
 *
 * The exact posterior isn't normal, so we keep its mean and standard
 * deviation (moment matching, as in Glicko and TrueSkill). This only updates
 * what we believe. Learning from the question is a separate step (ADR-0051).
 * Throws RangeError for invalid inputs or unrepresentable grid logits or moments.
 */
export function updateAbilityWith(prior: Ability, q: QuestionParams, score: number): Ability {
  if (!(score >= 0 && score <= 1)) throw new RangeError(`score must be in [0, 1], got ${score}`);
  if (!Number.isFinite(prior.mean)) throw new RangeError("ability mean must be finite");
  if (!Number.isFinite(prior.uncertainty) || prior.uncertainty < 0) {
    throw new RangeError("uncertainty must be finite and nonnegative");
  }
  if (!Number.isFinite(q.difficulty)) throw new RangeError("difficulty must be finite");
  if (!Number.isFinite(q.discrimination) || q.discrimination < 0) {
    throw new RangeError("discrimination must be finite and nonnegative");
  }
  if (!(q.guessing >= 0 && q.guessing < 1)) throw new RangeError("guessing must be in [0, 1)");
  if (prior.uncertainty === 0) return { ...prior };

  const center = q.discrimination * (prior.mean - q.difficulty);
  const scale = q.discrimination * prior.uncertainty;
  const halfWidth = scale * GRID_HALF_WIDTH;
  if (!Number.isFinite(Math.abs(center) + halfWidth)) {
    throw new RangeError("ability grid logits must be finite");
  }

  // On a one-sided grid the linear term's coefficient is constant. Omit
  // its center before adding the log prior, even if center + offset rounds to center.
  const oneSided = Math.abs(center) > halfWidth;
  const logWeights = GRID.map(({ z, logWeight }) => {
    const offset = scale * z;
    const x = center + offset;
    return logWeight + logLikelihood(x, oneSided ? offset : x, q.guessing, score);
  });
  const maxLog = Math.max(...logWeights);

  // Center in grid units. Using square roots of the weights with hypot
  // lets us compute a standard deviation even when its square underflows.
  const roots = logWeights.map((w) => Math.exp((w - maxLog) / 2));
  let norm = 0;
  let sum = 0;
  for (let i = 0; i < GRID_POINTS; i++) {
    const w = roots[i]! ** 2;
    norm += w;
    sum += w * GRID[i]!.z;
  }
  const meanZ = sum / norm;
  const deviations = roots.map((root, i) => root * (GRID[i]!.z - meanZ));
  const sdZ = Math.hypot(...deviations) / Math.sqrt(norm);
  const mean = prior.mean + prior.uncertainty * meanZ;
  const uncertainty = prior.uncertainty * sdZ;
  if (!Number.isFinite(mean) || !Number.isFinite(uncertainty) || uncertainty === 0) {
    throw new RangeError("ability update cannot represent the posterior moments");
  }
  return { mean, uncertainty };
}

/**
 * Updates the ability estimate and uncertainty for one item after a marked
 * answer (ADR-0010, ADR-0011, ADR-0071). `score` is the share of the item's
 * marks earned, from 0 to 1. For a question on several items, call this once
 * per rubric part with that part's score.
 *
 * This is the item's direct estimate. Sharing between items through the
 * topic layer (B2) and prerequisites (C1) is `sharedAbilities` (#59).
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
