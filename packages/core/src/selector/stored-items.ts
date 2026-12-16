import type { MapStore } from "../db/map-store.js";
import type { ItemId } from "../map/types.js";
import type { CourseItem } from "./score.js";

/** Load the graph for pickNext without guessing values missing from extraction.
 * A past paper's conditional shares do not establish exam weights (ADR-0059). */
export function storedCourseItems(
  store: MapStore,
  estimates: ReadonlyMap<ItemId, Pick<CourseItem, "marks" | "difficulty">>,
): Map<ItemId, CourseItem> {
  const map = store.readMap();
  if (!map) throw new Error("No stored course for this learner");
  const items = new Map<ItemId, CourseItem>();
  for (const { id } of map.items) {
    const value = estimates.get(id);
    if (
      !value ||
      !Number.isFinite(value.marks) ||
      value.marks < 0 ||
      !Number.isFinite(value.difficulty)
    ) {
      throw new Error("Each stored item needs marks at stake and a reference difficulty");
    }
    items.set(id, {
      id,
      marks: value.marks,
      difficulty: value.difficulty,
      prerequisites: [],
      dependents: [],
    });
  }
  for (const { from, to, anyOfGroup } of map.edges) {
    items.get(from)!.dependents.push(to);
    items
      .get(to)!
      .prerequisites.push(
        anyOfGroup === undefined ? { itemId: from } : { itemId: from, anyOfGroup },
      );
  }
  return items;
}
