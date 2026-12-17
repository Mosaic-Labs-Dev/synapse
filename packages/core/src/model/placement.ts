// The placement test: a short first session that seeds the student model
// (ADR-0012, ADR-0057), using the evidence from #307 (ADR-0110). It picks
// items and stops; it never classifies an item as known (C16 is unset).

import type { Ability } from "../learner/types.js";
import type { CourseMap, ItemId } from "../map/types.js";
import type { Tunables } from "../tunables/tunables.js";
import { startingAbility, updateAbilityWith, type QuestionParams } from "./irt.js";

/** One marked placement answer. `score` is the share of marks earned, 0 to 1. */
export interface PlacementAnswer {
  itemId: ItemId;
  score: number;
}

/** Where a placement test has got to. Never mutated; each answer returns a new state. */
export interface PlacementState {
  /** Current ability per item. Only answered items move (ADR-0038). */
  abilities: ReadonlyMap<ItemId, Ability>;
  /** Answers in the order they were given. */
  answers: readonly PlacementAnswer[];
}

type PlacementMap = Pick<CourseMap, "items" | "edges">;

/** Every item starts at the cold-start prior (A9, B1; ADR-0057). */
export function startPlacement(map: PlacementMap, tunables: Tunables): PlacementState {
  const start = startingAbility(tunables);
  return {
    abilities: new Map(map.items.map((item) => [item.id, { ...start }])),
    answers: [],
  };
}

/**
 * How many questions the placement test asks: the lower end of C6. Within the
 * accepted range, the shorter end gave higher expected marks in every arm of
 * the #307 pilot (docs/research/307-placement.md).
 */
export function placementLength(tunables: Tunables): number {
  return tunables.get<{ low: number; high: number }>("C6").low;
}

/**
 * Records one marked answer. Only the answered item's ability is updated
 * (ADR-0071). Neighbours keep their mean and uncertainty: sharing along
 * prerequisite links needs C1, which is still TBD, and untested items stay
 * uncertain until asked (ADR-0038).
 */
export function recordPlacementAnswer(
  state: PlacementState,
  itemId: ItemId,
  question: QuestionParams,
  score: number,
): PlacementState {
  const prior = state.abilities.get(itemId);
  if (!prior) throw new Error(`Item ${itemId} is not in the placement map`);
  const abilities = new Map(state.abilities);
  abilities.set(itemId, updateAbilityWith(prior, question, score));
  return { abilities, answers: [...state.answers, { itemId, score }] };
}

/**
 * The next item to ask, or null when the test should stop: after
 * `placementLength` answers, or once every item has been asked.
 *
 * Unasked items are ranked by, in order:
 * 1. Highest current uncertainty (ADR-0011, ADR-0012).
 * 2. Direction from earlier answers along prerequisite links (ADR-0009):
 *    first the direct prerequisites of an item not answered in full, then
 *    items below no fully answered item, then items below one.
 * 3. More direct prerequisites (the connected arm of #307).
 * 4. More prerequisites in total, so the test works top-down.
 * 5. Map order.
 * No step uses a weight or threshold, so none needs a value.
 */
export function nextPlacementItem(
  map: PlacementMap,
  state: PlacementState,
  tunables: Tunables,
): ItemId | null {
  if (state.answers.length >= placementLength(tunables)) return null;

  const prerequisites = directPrerequisites(map);
  const asked = new Set(state.answers.map((a) => a.itemId));
  const missed = new Set(state.answers.filter((a) => a.score < 1).map((a) => a.itemId));
  // A full-marks answer on an item counts only if it was never missed.
  const passed = [...asked].filter((id) => !missed.has(id));

  const checkNext = new Set([...missed].flatMap((id) => prerequisites.get(id) ?? []));
  const belowPassed = new Set(passed.flatMap((id) => [...allPrerequisites(id, prerequisites)]));

  const direction = (id: ItemId) => (checkNext.has(id) ? 0 : belowPassed.has(id) ? 2 : 1);

  const candidates = map.items
    .map((item, order) => ({
      id: item.id,
      order,
      uncertainty: ability(state, item.id).uncertainty,
      direction: direction(item.id),
      direct: prerequisites.get(item.id)?.length ?? 0,
      total: allPrerequisites(item.id, prerequisites).size,
    }))
    .filter((c) => !asked.has(c.id));

  if (candidates.length === 0) return null;
  candidates.sort(
    (a, b) =>
      b.uncertainty - a.uncertainty ||
      a.direction - b.direction ||
      b.direct - a.direct ||
      b.total - a.total ||
      a.order - b.order,
  );
  return candidates[0]!.id;
}

function ability(state: PlacementState, id: ItemId): Ability {
  const found = state.abilities.get(id);
  if (!found) throw new Error(`Item ${id} has no ability in the placement state`);
  return found;
}

/** Each item's distinct direct prerequisites, ignoring links to unknown items. */
function directPrerequisites(map: PlacementMap): Map<ItemId, ItemId[]> {
  const known = new Set(map.items.map((i) => i.id));
  const result = new Map<ItemId, ItemId[]>();
  for (const { from, to } of map.edges) {
    if (from === to || !known.has(from) || !known.has(to)) continue;
    const list = result.get(to) ?? [];
    if (!list.includes(from)) list.push(from);
    result.set(to, list);
  }
  return result;
}

/** Every item below `id` through prerequisite links. Safe on cycles. */
function allPrerequisites(id: ItemId, prerequisites: Map<ItemId, ItemId[]>): Set<ItemId> {
  const seen = new Set<ItemId>();
  const stack = [...(prerequisites.get(id) ?? [])];
  while (stack.length) {
    const next = stack.pop()!;
    if (next === id || seen.has(next)) continue;
    seen.add(next);
    stack.push(...(prerequisites.get(next) ?? []));
  }
  return seen;
}
