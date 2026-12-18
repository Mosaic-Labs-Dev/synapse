// Whether a topic counts as mastered for a student. This is a gating and
// reporting label only (ADR-0157): selection never reads it, so a mastered
// topic is still scored and served like any other. Keep the rule here, in one
// place, so it can follow the algorithms as they change.

import type { ItemBelief } from "../selector/score.js";
import type { Tunables } from "../tunables/tunables.js";
import { Fsrs } from "./fsrs.js";
import { chanceCorrect } from "./irt.js";

/**
 * Chance of a fully right answer to a reference-difficulty question now:
 * ability times recall, as the progress view shows it.
 */
export function chanceNow(belief: ItemBelief, now: Date, tunables: Tunables): number {
  const ability = chanceCorrect(belief.ability.mean, {
    difficulty: 0,
    discrimination: tunables.number("C13"),
    guessing: 0,
  });
  const recall = belief.memory ? Fsrs.fromTunables(tunables).recallAt(belief.memory, now) : 1;
  return ability * recall;
}

/**
 * Whether a topic counts as mastered: it has a memory (a clear unaided recall
 * has started it, C43) and its chance now reaches C110. While C110 is unset
 * nothing counts as mastered.
 */
export function isMastered(belief: ItemBelief | undefined, now: Date, tunables: Tunables): boolean {
  if (!belief?.memory || tunables.sourceOf("C110") === "unset") return false;
  return chanceNow(belief, now, tunables) >= tunables.number("C110");
}
