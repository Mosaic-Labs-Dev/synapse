// Which stretch parts may be offered now (ADR-0157). A stretch part is an exam
// part outside the syllabus map (ADR-0152); where it came from decides when.

import { isMastered } from "../model/mastery.js";
import type { ItemId } from "../map/types.js";
import type { Tunables } from "../tunables/tunables.js";
import type { ItemBelief } from "./score.js";

/**
 * Where a stretch part came from. "A": the course's own past papers, specimen
 * papers, examiner reports, or course- or teacher-written questions; offered
 * once the topics it builds on are mastered. "B": reading-list textbooks and
 * questions from anywhere else; offered once all main content is mastered.
 * Generated or unsourced questions have no tier and are never offered.
 */
export type StretchTier = "A" | "B";

export interface TieredStretchPart {
  /** Absent or unrecognised means unsourced: never offered. */
  tier?: StretchTier | undefined;
  /** The topics the part builds on, from its secondary tags. Used by tier A. */
  prerequisiteItemIds?: readonly ItemId[];
}

/**
 * The parts the gate lets through. Tier A needs every prerequisite topic
 * mastered; a tier A part that names none has nothing to build on, so it waits
 * for all content like tier B. Tier B needs every topic mastered, and a course
 * with no topics never qualifies.
 */
export function gateStretchParts<P extends TieredStretchPart>(
  parts: readonly P[],
  courseItemIds: readonly ItemId[],
  beliefs: ReadonlyMap<ItemId, ItemBelief>,
  now: Date,
  tunables: Tunables,
): P[] {
  const mastered = (id: ItemId) => isMastered(beliefs.get(id), now, tunables);
  let all: boolean | undefined;
  const allMastered = () => (all ??= courseItemIds.length > 0 && courseItemIds.every(mastered));
  return parts.filter((part) => {
    if (part.tier === "A") {
      const known = (part.prerequisiteItemIds ?? []).filter((id) => beliefs.has(id));
      return known.length > 0 ? known.every(mastered) : allMastered();
    }
    return part.tier === "B" ? allMastered() : false;
  });
}
