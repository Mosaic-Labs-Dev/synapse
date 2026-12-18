// Gates for stretch questions: exam parts outside the syllabus map (ADR-0152,
// ADR-0157). A part's source tier decides how it is offered. Nothing here
// changes how selection scores or serves on-syllabus items.

import type { ItemId } from "../map/types.js";
import { chanceCorrect } from "../model/irt.js";
import type { Tunables } from "../tunables/tunables.js";
import { settingsFromTunables, type ItemBelief } from "./score.js";

/** Reference difficulty for "confidence": a question of average difficulty (logit 0). */
const REFERENCE_DIFFICULTY = 0;

/** Where a stretch part came from (ADR-0157). Unsourced and generated questions have no tier. */
export type SourceTier = "A" | "B";

/** A part that matches no topic (ADR-0152). It has no item, so no share (C36). */
export interface StretchPart {
  fileName: string;
  partId: string;
  /** A: the course's own material. B: a textbook or anywhere else. Missing: never offered. */
  tier?: SourceTier | undefined;
  /** Items the part builds on. Every one must clear the stretch bar for a Tier A part. */
  prerequisites?: readonly ItemId[];
}

function optional(tunables: Tunables, id: string): number | null {
  return tunables.sourceOf(id) === "unset" ? null : tunables.number(id);
}

/** Chance of a correct answer on an average question: the "confidence" of ADR-0157. */
export function confidence(belief: ItemBelief, tunables: Tunables): number {
  const { discrimination } = settingsFromTunables(tunables);
  return chanceCorrect(belief.ability.mean, {
    difficulty: REFERENCE_DIFFICULTY,
    discrimination,
    guessing: 0,
  });
}

/**
 * The one mastery check (C112, C113): confident and stable. Unset thresholds,
 * or an item with no memory yet, mean not mastered. A label for gating and
 * reporting only: selection never calls it, so a mastered item is still served.
 */
export function isMastered(belief: ItemBelief | undefined, tunables: Tunables): boolean {
  const bar = optional(tunables, "C112");
  const days = optional(tunables, "C113");
  if (!belief || bar === null || days === null || !belief.memory) return false;
  return confidence(belief, tunables) >= bar && belief.memory.stability >= days;
}

/** True when the course has items and every one is mastered (the Tier B gate). */
export function allMastered(
  items: readonly { id: ItemId }[],
  beliefs: ReadonlyMap<ItemId, ItemBelief>,
  tunables: Tunables,
): boolean {
  return items.length > 0 && items.every((i) => isMastered(beliefs.get(i.id), tunables));
}

/**
 * Whether the source tier lets a part be offered now. Tier A needs every
 * prerequisite at or above C111, and no mastery. Tier B needs all main
 * content mastered. No tier, or an unset threshold, keeps the gate closed.
 */
export function stretchGateOpen(
  part: StretchPart,
  items: readonly { id: ItemId }[],
  beliefs: ReadonlyMap<ItemId, ItemBelief>,
  tunables: Tunables,
): boolean {
  if (part.tier === "A") {
    const bar = optional(tunables, "C111");
    if (bar === null) return false;
    return (part.prerequisites ?? []).every((id) => {
      const belief = beliefs.get(id);
      return belief !== undefined && confidence(belief, tunables) >= bar;
    });
  }
  if (part.tier === "B") return allMastered(items, beliefs, tunables);
  return false;
}

/**
 * Occasionally offers a stretch part. Returns undefined, so the caller picks an
 * on-syllabus item, while C109 is unset or 0, when no part passes its gate, or
 * when the draw misses. A stretch part belongs to no item: a mark on it is
 * never replayed into `practiceBeliefs`, so it changes no topic's estimate.
 */
export function pickStretchPart<P extends StretchPart>(input: {
  parts: readonly P[];
  items: readonly { id: ItemId }[];
  beliefs: ReadonlyMap<ItemId, ItemBelief>;
  tunables: Tunables;
  random?: () => number;
}): P | undefined {
  if (input.tunables.sourceOf("C109") === "unset") return undefined;
  const chance = input.tunables.number("C109");
  if (chance <= 0) return undefined;
  const open = input.parts.filter((p) =>
    stretchGateOpen(p, input.items, input.beliefs, input.tunables),
  );
  if (open.length === 0) return undefined;
  const random = input.random ?? Math.random;
  if (random() >= chance) return undefined;
  return open[Math.min(open.length - 1, Math.floor(random() * open.length))];
}
