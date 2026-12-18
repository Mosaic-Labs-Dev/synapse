// The topic layer: items in the same topic share information (B2), and
// tested prerequisites nudge an untested item's starting mean (C1).
// ADR-0010, ADR-0038, ADR-0057. See README.md for the derivation.

import type { Ability } from "../learner/types.js";
import type { Tunables } from "../tunables/tunables.js";
import { STARTING_ABILITY_MEAN } from "./irt.js";

/** The map fields the topic layer reads. */
export type SharingItem = { id: string; topicId?: string | undefined };
export type SharingEdge = { from: string; to: string };

export type SharedAbilities = {
  /**
   * One estimate per topic with at least one item. Empty while B2 is unset
   * or 0: there is no topic layer then.
   */
  topics: Record<string, Ability>;
  /** One estimate per item in `items`. */
  items: Record<string, Ability>;
};

/** A tunable that is unset counts as switched off. */
function optional(tunables: Tunables, id: string): number | null {
  return tunables.sourceOf(id) === "unset" ? null : tunables.number(id);
}

/**
 * Ability estimates for every item and topic, sharing information through
 * the topic layer (B2) and prerequisite edges (C1).
 *
 * `direct` holds each tested item's own posterior: the result of updating
 * `startingAbility` (A9, B1) with that item's answers only, as
 * `updateAbility` gives it. Untested items are left out. Because only direct
 * evidence is read, a shift that one item received from another is never
 * passed on (#306).
 *
 * The model is hierarchical. An item's ability is its topic's level plus an
 * item effect with SD B1. The topic level starts at A9 with SD B2. With B2
 * unset or 0 every item keeps its direct estimate, and an untested item
 * starts at A9 with SD B1, exactly as without the layer.
 *
 * An untested item starts at its topic's estimate, plus C1 times the mean
 * shift from A9 of its tested direct prerequisites. Its SD is never below B1,
 * so it stays uncertain until it is asked about (ADR-0038). A prerequisite in
 * the same topic is skipped while the topic layer is on, because its evidence
 * already reaches the item through the topic estimate. With C1 unset there is
 * no prerequisite nudge.
 *
 * Tested items are pulled towards the rest of their topic. Prerequisites do
 * not nudge an item once it has been tested.
 */
export function sharedAbilities(
  items: readonly SharingItem[],
  edges: readonly SharingEdge[],
  direct: Readonly<Record<string, Ability>>,
  tunables: Tunables,
): SharedAbilities {
  const start = STARTING_ABILITY_MEAN;
  const b1 = tunables.number("B1");
  if (!Number.isFinite(b1) || b1 <= 0) throw new RangeError("B1 must be finite and positive");
  const b2 = optional(tunables, "B2");
  const c1 = optional(tunables, "C1");
  const layer = b2 !== null && b2 > 0;
  const v1 = b1 * b1;

  for (const [id, a] of Object.entries(direct)) {
    if (!Number.isFinite(a.mean) || !Number.isFinite(a.uncertainty) || a.uncertainty < 0) {
      throw new RangeError(`direct ability for ${id} must be finite with nonnegative uncertainty`);
    }
  }

  // Each tested item tells us about its topic level. Dividing its posterior by
  // the N(A9, B1) start leaves a normal likelihood for the item's ability.
  // Adding the item effect's variance B1² turns that into evidence on the
  // topic level with precision (B1² − s²)/B1⁴ and precision × shift
  // (m − A9)/B1². An item whose SD is not below B1 carries no usable evidence.
  const evidence = (a: Ability) =>
    a.uncertainty < b1
      ? { precision: (v1 - a.uncertainty ** 2) / (v1 * v1), info: (a.mean - start) / v1 }
      : { precision: 0, info: 0 };

  const topicSums = new Map<string, { precision: number; info: number }>();
  if (layer) {
    for (const item of items) {
      if (item.topicId === undefined) continue;
      const sum = topicSums.get(item.topicId) ?? { precision: 1 / (b2 * b2), info: 0 };
      const a = direct[item.id];
      if (a) {
        const e = evidence(a);
        sum.precision += e.precision;
        sum.info += e.info;
      }
      topicSums.set(item.topicId, sum);
    }
  }

  const topics: Record<string, Ability> = {};
  for (const [topicId, sum] of topicSums) {
    topics[topicId] = {
      mean: start + sum.info / sum.precision,
      uncertainty: 1 / Math.sqrt(sum.precision),
    };
  }

  const topicOf = new Map(items.map((i) => [i.id, i.topicId]));
  const prerequisites = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const set = prerequisites.get(edge.to) ?? new Set<string>();
    set.add(edge.from);
    prerequisites.set(edge.to, set);
  }

  const result: Record<string, Ability> = {};
  for (const item of items) {
    const own = direct[item.id];
    const sum = item.topicId === undefined ? undefined : topicSums.get(item.topicId);

    if (own) {
      result[item.id] = sum ? pooled(own, sum, evidence(own), start, v1) : { ...own };
      continue;
    }

    let mean = sum ? start + sum.info / sum.precision : start;
    const variance = sum ? v1 + 1 / sum.precision : v1;
    if (c1 !== null) {
      const shifts: number[] = [];
      for (const from of prerequisites.get(item.id) ?? []) {
        const a = direct[from];
        if (!a || !topicOf.has(from)) continue;
        if (sum && topicOf.get(from) === item.topicId) continue;
        shifts.push(a.mean - start);
      }
      if (shifts.length > 0) mean += (c1 * shifts.reduce((x, y) => x + y, 0)) / shifts.length;
    }
    result[item.id] = { mean, uncertainty: Math.sqrt(variance) };
  }
  return { topics, items: result };
}

/**
 * A tested item's estimate given its own answers and the rest of its topic:
 * the topic level estimated without this item, plus the item effect (B1²),
 * is the prior; the item's own answers are the likelihood.
 */
function pooled(
  own: Ability,
  sum: { precision: number; info: number },
  e: { precision: number; info: number },
  start: number,
  v1: number,
): Ability {
  if (own.uncertainty === 0) return { ...own };
  const restPrecision = sum.precision - e.precision;
  const restMean = (sum.info - e.info) / restPrecision;
  const priorPrecision = 1 / (v1 + 1 / restPrecision);
  const ownVariance = own.uncertainty ** 2;
  // The item's own likelihood: posterior over the N(A9, B1) start.
  const likelihoodPrecision = Math.max(0, 1 / ownVariance - 1 / v1);
  const likelihoodInfo = likelihoodPrecision > 0 ? (own.mean - start) / ownVariance : 0;
  const precision = priorPrecision + likelihoodPrecision;
  return {
    mean: start + (priorPrecision * restMean + likelihoodInfo) / precision,
    uncertainty: 1 / Math.sqrt(precision),
  };
}
