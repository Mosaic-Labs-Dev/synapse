import type { StudentData } from "../store/store.js";
import type { ItemId } from "../map/types.js";
import { NotImplementedError } from "../not-implemented.js";
import type { Tunables } from "../tunables/tunables.js";

/** How an item is presented (ADR-0008). Teaching is one framing. */
export type Framing = "retrieval" | "worked-example" | "self-explanation" | "teach";

export interface Selection {
  itemId: ItemId;
  framing: Framing;
}

/**
 * Picks the next item and framing together, by expected exam marks gained per
 * minute of study (ADR-0003, ADR-0008).
 *
 * TODO(#5): implement selector v1.
 */
export function selectNext(_data: StudentData, _tunables: Tunables, _now: Date): Selection {
  throw new NotImplementedError("Question selection", 5);
}
