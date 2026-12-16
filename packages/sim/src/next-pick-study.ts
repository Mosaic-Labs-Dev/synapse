// How many marking outcomes change the next pick (#493).
//
// At each pick of a simulated run, apply every possible marking outcome to a
// copy of the selector's beliefs and see which question would come next. The
// question shapes come from ADR-0039 (per-part marks), ADR-0027 (several items
// per question) and C69 (a partial score counts as that share of a correct
// answer). Outcome probabilities use the selector's own predicted chance and
// treat rubric parts as independent, an assumption of this study.

import type { Candidate } from "@synapse/core";
import { runCells, type Cell, type ExperimentConfig } from "./experiment.js";
import { mixSeed, seeded } from "./random.js";
import type { PickProbe, ProbeUpdate } from "./simulate.js";

/** A question shape whose marking outcomes are enumerated. */
export type Shape = { kind: "binary" } | { kind: "rubric"; parts: number } | { kind: "two-items" };

export const SHAPES: readonly { name: string; shape: Shape }[] = [
  { name: "binary (multiple choice, one item)", shape: { kind: "binary" } },
  { name: "free text, 2 rubric parts, one item", shape: { kind: "rubric", parts: 2 } },
  { name: "free text, 3 rubric parts, one item", shape: { kind: "rubric", parts: 3 } },
  { name: "two items, each right or wrong", shape: { kind: "two-items" } },
];

interface Outcome {
  updates: ProbeUpdate[];
  probability: number;
}

function binomial(n: number, k: number): number {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
}

/** Every outcome of a question of this shape, with its predicted probability. */
export function outcomes(probe: PickProbe, shape: Shape): Outcome[] | null {
  const { pick } = probe;
  const p = Math.min(1, Math.max(0, pick.chanceRightNow));
  if (shape.kind === "binary") {
    return [
      { updates: [{ itemId: pick.itemId, score: 1 }], probability: p },
      { updates: [{ itemId: pick.itemId, score: 0 }], probability: 1 - p },
    ];
  }
  if (shape.kind === "rubric") {
    const n = shape.parts;
    return Array.from({ length: n + 1 }, (_, k) => ({
      updates: [{ itemId: pick.itemId, score: k / n }],
      probability: binomial(n, k) * p ** k * (1 - p) ** (n - k),
    }));
  }
  // The second item is the best-scored other item at this pick.
  const partner = probe.candidates.find((c) => c.itemId !== pick.itemId && !c.lessonFormat);
  if (!partner) return null;
  const q = Math.min(1, Math.max(0, partner.chanceRightNow));
  const result: Outcome[] = [];
  for (const a of [1, 0]) {
    for (const b of [1, 0]) {
      result.push({
        updates: [
          { itemId: pick.itemId, score: a },
          { itemId: partner.itemId, score: b },
        ],
        probability: (a ? p : 1 - p) * (b ? q : 1 - q),
      });
    }
  }
  return result;
}

const key = (c: Candidate | undefined) =>
  c ? `${c.itemId}|${c.questionFormat}|${c.lessonFormat ?? ""}` : "none";

/** One pick's measurements for one shape. */
export interface PickMeasure {
  outcomes: number;
  /** Distinct next picks over the outcomes, with one stored draw shared by all outcomes. */
  distinctStored: number;
  /**
   * Chance that one question, prepared for the most likely outcome under the
   * stored draw, is the pick after the actual outcome.
   */
  hitOneStored: number;
  /**
   * Fresh draw after the answer: chance that one question, prepared from an
   * earlier draw for the most likely outcome, is the pick.
   */
  hitOneFresh: number;
  /**
   * Fresh draw after the answer: chance that the question prepared (from an
   * earlier draw) for the actual outcome is the pick, preparing one per outcome.
   */
  hitEachFresh: number;
}

/** Measures one pick. `seed` fixes the stored draw and the fresh draws. */
export function measure(probe: PickProbe, shape: Shape, seed: number): PickMeasure | null {
  const list = outcomes(probe, shape);
  if (!list) return null;
  const stored = list.map((o) => key(probe.nextPick(o.updates, seeded(mixSeed(seed, 1)))));
  const likely = list.reduce(
    (best, o, i) => (o.probability > list[best]!.probability ? i : best),
    0,
  );
  const prepared = list.map((o, i) => key(probe.nextPick(o.updates, seeded(mixSeed(seed, 2, i)))));
  let hitOneStored = 0;
  let hitOneFresh = 0;
  let hitEachFresh = 0;
  list.forEach((o, i) => {
    if (stored[i] === stored[likely]) hitOneStored += o.probability;
    const actual = key(probe.nextPick(o.updates, seeded(mixSeed(seed, 3, i))));
    if (actual === prepared[likely]) hitOneFresh += o.probability;
    if (actual === prepared[i]) hitEachFresh += o.probability;
  });
  return {
    outcomes: list.length,
    distinctStored: new Set(stored).size,
    hitOneStored,
    hitOneFresh,
    hitEachFresh,
  };
}

/** Summary over many picks for one shape. */
export interface ShapeSummary {
  picks: number;
  outcomes: number;
  /** Share of picks with 1, 2, 3, … distinct next picks (index 0 is one pick). */
  distinctShares: number[];
  meanDistinct: number;
  meanHitOneStored: number;
  meanHitOneFresh: number;
  meanHitEachFresh: number;
  /**
   * Standard errors of the four means above, treating picks as independent.
   * Picks within one student are correlated, so these understate the spread.
   */
  standardErrors: {
    distinct: number;
    hitOneStored: number;
    hitOneFresh: number;
    hitEachFresh: number;
  };
}

export function summarise(measures: readonly PickMeasure[]): ShapeSummary {
  const n = measures.length;
  const most = Math.max(0, ...measures.map((m) => m.distinctStored));
  const counts = Array.from({ length: most }, () => 0);
  for (const m of measures) counts[m.distinctStored - 1]!++;
  const mean = (f: (m: PickMeasure) => number) =>
    n ? measures.reduce((a, m) => a + f(m), 0) / n : NaN;
  const se = (f: (m: PickMeasure) => number) => {
    if (n < 2) return NaN;
    const m = mean(f);
    return Math.sqrt(measures.reduce((a, x) => a + (f(x) - m) ** 2, 0) / (n - 1) / n);
  };
  return {
    picks: n,
    outcomes: measures[0]?.outcomes ?? 0,
    distinctShares: counts.map((c) => c / n),
    meanDistinct: mean((m) => m.distinctStored),
    meanHitOneStored: mean((m) => m.hitOneStored),
    meanHitOneFresh: mean((m) => m.hitOneFresh),
    meanHitEachFresh: mean((m) => m.hitEachFresh),
    standardErrors: {
      distinct: se((m) => m.distinctStored),
      hitOneStored: se((m) => m.hitOneStored),
      hitOneFresh: se((m) => m.hitOneFresh),
      hitEachFresh: se((m) => m.hitEachFresh),
    },
  };
}

/** Runs the cells and measures every `every`-th pick for each shape. */
export function runNextPickStudy(
  config: Omit<ExperimentConfig, "probe">,
  cells: readonly Cell[],
  every = 1,
): Map<string, PickMeasure[]> {
  const results = new Map<string, PickMeasure[]>(SHAPES.map(({ name }) => [name, []]));
  let count = 0;
  runCells(
    {
      ...config,
      probe(probe) {
        if (count++ % every !== 0) return;
        for (const { name, shape } of SHAPES) {
          const m = measure(probe, shape, mixSeed(config.seed, 77, count));
          if (m) results.get(name)!.push(m);
        }
      },
    },
    cells,
  );
  return results;
}
