// The opening placement check (ADR-0147), shared by the chat and web study
// loops: which item to ask next while it runs, and ending it when the learner
// asks. It runs before any taught turn, until it reaches its length (C6) or the
// learner ends it. Imported work counts as answers already given.

import type { DatabaseSync } from "node:sqlite";
import { utcNow, uuidv7 } from "./db/ids.js";
import type { PracticeTurn } from "./selector/practice-pick.js";
import type { Edge, Item } from "./map/types.js";
import { nextPlacementItem, recordPlacementAnswer, startPlacement } from "./model/placement.js";
import type { Tunables } from "./tunables/tunables.js";

export interface PlacementScope {
  db: DatabaseSync;
  learner: string;
  /** The course snapshot the practice store is keyed on. */
  digest: string;
}

/** The next item to check, or undefined once placement is over. */
export function placementNext<T extends Item>(
  scope: PlacementScope,
  items: readonly T[],
  edges: readonly Edge[],
  history: readonly PracticeTurn[],
  tunables: Tunables,
  skip?: string,
): T | undefined {
  if (history.some((h) => !h.kind)) return undefined;
  const ended = scope.db
    .prepare("SELECT 1 FROM placement_ends WHERE learner_id = ? AND course_digest = ? LIMIT 1")
    .get(scope.learner, scope.digest);
  if (ended) return undefined;
  const map = { items: items.filter((i) => i.id !== skip), edges: [...edges] };
  const discrimination = tunables.number("C13");
  let state = startPlacement(map, tunables);
  for (const turn of history) {
    if (!state.abilities.has(turn.itemId)) continue;
    // No part mark, or no difficulty estimate (C4): skipped, as in the replay.
    if (turn.score === null || turn.question.difficulty === null) continue;
    state = recordPlacementAnswer(
      state,
      turn.itemId,
      { difficulty: turn.question.difficulty, discrimination, guessing: 0 },
      turn.score,
    );
  }
  const id = nextPlacementItem(map, state, tunables);
  return id ? items.find((i) => i.id === id) : undefined;
}

/** Records that the learner ended the placement check for this course. */
export function endPlacement(scope: PlacementScope): void {
  const now = utcNow();
  scope.db
    .prepare(
      `INSERT INTO placement_ends (id, learner_id, course_digest, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(uuidv7(), scope.learner, scope.digest, now, now);
}
