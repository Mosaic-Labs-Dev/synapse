// Research controls for #306 only. B2, C1 and C21 have no fitted values.
import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  expectedChanceCorrect,
  scoreCandidates,
  updateAbilityWith,
  type Ability,
  type CourseItem,
  type ItemBelief,
  type SelectorSettings,
} from "@synapse/core";
import { answerLoss } from "./placement.js";
import { mixSeed, normal, seeded } from "./random.js";
import { sharingAbilities, sharingBasis } from "./sharing-truth.js";

// Two topics with a pair of parallel chains each. Swapping parents within a
// pair preserves all degrees and the topic of each endpoint. See #350.
export function layout(cross: "neither" | "first" | "both", swap: "none" | "first" | "both") {
  const roots = [0, 0, 1, 1];
  const middle = cross === "neither" ? roots : roots.map((t) => 1 - t);
  const topics = [...roots, ...middle, ...(cross === "first" ? middle : roots)];
  const parents = topics.map((_, i) => (i < roots.length ? [] : [i - roots.length]));
  const tutor = parents.map(([p], i) => {
    if (p === undefined) return [];
    const wrong = swap === "both" || (swap === "first" && i < 2 * roots.length);
    return [wrong ? p ^ 1 : p];
  });
  return { topics, parents, tutor };
}

type Layout = ReturnType<typeof layout>;
export type World = {
  mean: number;
  student: number;
  topic: number;
  item: number;
  rho: number;
};

// T = topic, D = direct parent, H = exactly two hops upstream.
// Never propagate the same observation twice or propagate a nudge again.
// A source that meets two criteria gets the larger of the two weights.
export const arms = ["-", "T", "D", "H", "TD", "TH", "DH", "TDH"] as const;
export function routes({ topics, tutor }: Layout, arm: (typeof arms)[number]) {
  return topics.map((topic, i) => {
    const direct = tutor[i]!;
    const two = new Set(direct.flatMap((p) => tutor[p]!));
    return topics.map((t, j) => {
      if (i === j) return 0;
      if ((arm.includes("T") && t === topic) || (arm.includes("D") && direct.includes(j))) return 1;
      // Reciprocal distance is a stress case for ADR-0025, not an estimate.
      return arm.includes("H") && two.has(j) ? 1 / 2 : 0;
    });
  });
}

// Single-answer shifts, always measured against the same unshared prior.
// Untested SD stays at B1. Tested items leave the candidate set permanently.
export function guess(
  prior: Ability,
  shifts: Map<number, number>,
  weights: number[],
  strength: number,
): Ability {
  let sum = 0,
    count = 0;
  for (const [i, shift] of shifts) {
    const w = weights[i]!;
    if (w > 0) {
      sum += w * shift;
      count++;
    }
  }
  return { ...prior, mean: prior.mean + (count ? (strength * sum) / count : 0) };
}

export function draw(graph: Layout, world: World, student: number, discrimination: number) {
  const rng = seeded(mixSeed(306, student));
  const basis = sharingBasis(graph.parents, world.rho);
  const deviations = sharingAbilities(basis, graph.topics, world, {
    student: normal(rng),
    topic: [normal(rng), normal(rng)],
    item: graph.topics.map(() => normal(rng)),
  });
  // Keep true edges independent of tutor errors.
  const theta = deviations.map((x) => x + world.mean);
  const q = { difficulty: 0, guessing: 0, discrimination };
  const answers = theta.map((value) => rng() < chanceCorrect(value, q));
  // Shared random tie order independent of learner ability and exam form.
  const orderRng = seeded(mixSeed(306, student, 1));
  const order = theta
    .map((_, i) => ({ i, key: orderRng() }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.i);
  return { theta, answers, q, order };
}

type Draw = ReturnType<typeof draw>;

// All targets get one unassisted first answer, in graph order. The forecast
// at i can only use answers strictly before i, including for calibration.
export function forecast(
  { answers, q }: Draw,
  prior: Ability,
  weights: number[][],
  strength: number,
) {
  const shifts = new Map<number, number>();
  return answers.map((answer, i) => {
    const ability = guess(prior, shifts, weights[i]!, strength);
    const p = expectedChanceCorrect(ability, q);
    const y = Number(answer);
    shifts.set(i, updateAbilityWith(prior, q, y).mean - prior.mean);
    return { p, y, loss: answerLoss(p, answer), sd: ability.uncertainty };
  });
}

// A separate, equal-time adaptive probe. The selector sees equally weighted
// items and no A8 effects. The held-out paper covers one track of each pair.
export function practice(
  { theta, answers, q, order }: Draw,
  prior: Ability,
  weights: number[][],
  strength: number,
  settings: SelectorSettings,
  track: 0 | 1,
) {
  const shifts = new Map<number, number>();
  const remaining = new Map<string, CourseItem>();
  for (const i of order) {
    const id = String(i);
    remaining.set(id, {
      id,
      difficulty: q.difficulty,
      marks: 1,
      prerequisites: [],
      dependents: [],
    });
  }
  const now = new Date("2027-05-12");
  const examDate = new Date("2027-05-15");
  const budget = theta.length / 2;
  for (let step = 0; step < budget; step++) {
    const beliefs = new Map<string, ItemBelief>();
    for (const id of remaining.keys()) {
      beliefs.set(id, {
        ability: guess(prior, shifts, weights[Number(id)]!, strength),
        taught: true,
      });
    }
    const options = {
      ...DEFAULT_OPTIONS,
      sampling: "mean" as const,
      projection: "v0" as const,
      teachingAndSwitchCosts: false,
      prerequisiteCredit: false,
    };
    const pick = scoreCandidates({
      items: remaining,
      beliefs,
      settings,
      now,
      examDate,
      options,
      focus: { gain: 1, accuracy: 1 },
      speedFactor: 1,
      random: () => {
        throw new Error("Unexpected random draw");
      },
    }).find((c) => c.questionFormat === "worded");
    if (!pick) throw new Error("Missing worded candidate");
    const i = Number(pick.itemId);
    shifts.set(i, updateAbilityWith(prior, q, Number(answers[i])).mean - prior.mean);
    remaining.delete(pick.itemId);
  }
  // Isolate initial ability: no forgetting or A8 at exam. The synthetic
  // practice gain follows the unlearned-item update in simulate.ts.
  const gains: number[] = [];
  const marks = theta.reduce((total, value, i) => {
    const p = chanceCorrect(value, q);
    const delta = shifts.has(i)
      ? settings.delta *
        settings.questionGainMultiplier.worded *
        (p + (1 - p) * settings.wrongAnswerShare)
      : 0;
    const final = chanceCorrect(value + delta, q);
    gains.push(final - p);
    return i % 2 === track ? total + final : total;
  }, 0);
  const minutes = budget * settings.questionMinutes.worded;
  // Averaging over both possible papers cancels accidental track imbalance.
  // Sum the gains separately so reordering identical gains gives exactly zero
  // paired difference when every skill has the same true ability.
  const averageGainRate = gains.reduce((a, b) => a + b, 0) / (2 * minutes);
  return { rate: marks / minutes, averageGainRate, minutes, selected: [...shifts.keys()] };
}

// Two held-out tracks per rotation. Use 16 complete rotations in this pilot,
// giving 15 df. See #320 for the t quantile and degenerate-case caveat.
export const rotations = 16;
export function pairedRates(differences: number[]) {
  if (differences.length !== 2 * rotations || !differences.every(Number.isFinite))
    throw new RangeError("Need complete paired rotations");
  const values = Array.from(
    { length: rotations },
    (_, k) => (differences[2 * k]! + differences[2 * k + 1]!) / 2,
  );
  const delta = values.reduce((x, y) => x + y, 0) / rotations;
  if (values.every((x) => x === values[0])) return { delta, se: 0, interval: null };
  const se = Math.sqrt(
    values.reduce((s, y) => s + (y - delta) ** 2, 0) / (rotations * (rotations - 1)),
  );
  const half = 2.131449545559323 * se;
  return { delta, se, interval: [delta - half, delta + half] };
}

export function calibration(rows: { p: number; y: number }[]) {
  // Two groups, according to which binary outcome was more probable.
  const errors = [0, 0];
  for (const { p, y } of rows) {
    const i = Number(p >= 0.5);
    errors[i] = errors[i]! + p - y;
  }
  return (Math.abs(errors[0]!) + Math.abs(errors[1]!)) / rows.length;
}
