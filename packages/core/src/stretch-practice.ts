// Stretch practice in the study loops (ADR-0157): offering an off-syllabus
// past-paper part in place of an on-syllabus item, and asking it as a turn.
// Shared by the chat loop and the web loop.

import type { StoredStretchPart } from "./db/map-store.js";
import type { StretchSource } from "./db/practice-store.js";
import type { Item } from "./map/types.js";
import {
  learnerBeliefs,
  pickGatedStretchPart,
  type PracticeTurn,
} from "./selector/practice-pick.js";
import type { Tunables } from "./tunables/tunables.js";

/** A stretch part names no topic, so its turn uses this ID instead of an item ID. */
export const STRETCH_ID_PREFIX = "stretch:";

export function stretchItemId(source: Pick<StretchSource, "fileName" | "partId">): string {
  return `${STRETCH_ID_PREFIX}${source.fileName}#${source.partId}`;
}

/** Loads the course's stretch parts; hosts read them from the course copy in SQLite. */
export type StretchLoader = () => Promise<StoredStretchPart[]>;

/**
 * A stretch part for this pick, or undefined to pick an on-syllabus item.
 * The learner's beliefs come from the replayed history, which leaves stretch
 * turns out, so a stretch mark never moves them.
 */
export function offerStretch(input: {
  parts: readonly StoredStretchPart[];
  items: readonly Pick<Item, "id" | "topicId">[];
  edges: readonly { from: string; to: string }[];
  history: readonly PracticeTurn[];
  tunables: Tunables;
  now: Date;
  random?: () => number;
}): StoredStretchPart | undefined {
  if (input.parts.length === 0) return undefined;
  const beliefs = learnerBeliefs(input.items, input.edges, input.history, input.tunables);
  return pickGatedStretchPart({
    parts: input.parts,
    courseItemIds: input.items.map((i) => i.id),
    beliefs,
    now: input.now,
    tunables: input.tunables,
    ...(input.random ? { random: input.random } : {}),
  });
}

/** The question asked for a stretch part: its own wording, marked without a topic. */
export function stretchSpec(part: StoredStretchPart) {
  return {
    version: 1 as const,
    format: "free-text" as const,
    answerType: "text" as const,
    prompt: part.text,
    itemIds: [stretchItemId(part)],
    rubric: [
      {
        itemId: stretchItemId(part),
        marks: 1,
        criteria:
          "Stretch question from a past paper, outside the syllabus map. No mark scheme was kept: mark the answer on its own reasoning.",
      },
    ],
  };
}

/** Reads the parts only when C109 could offer one, so a learner with it unset costs nothing. */
export async function loadStretchParts(
  load: StretchLoader,
  tunables: Tunables,
): Promise<StoredStretchPart[]> {
  return tunables.sourceOf("C109") === "unset" ? [] : load();
}

export function stretchSource(part: StoredStretchPart): StretchSource {
  return { fileName: part.fileName, partId: part.partId, tier: part.tier };
}
