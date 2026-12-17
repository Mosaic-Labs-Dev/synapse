// Past-paper parts as style examples for question generation (#158, ADR-0044).
//
// A past-paper part may be shown to the generator only when the student chose
// "Allow direct practice" for its paper, reuse of its text is permitted, and
// the paper's matches are resolved. Anything else, including a missing or
// pending choice, is withheld: "Save for timed conditions" keeps the original
// out of style examples, and unanswered or unresolved papers are withheld.
// Stored papers come from MapStore.paperParts() through stylePapersFromStore.

import type { StoredPaper } from "../db/map-store.js";
import type { Tunables } from "../tunables/tunables.js";

/** The student's confirmed choice for a paper (C30). */
export type PaperChoice = "save-for-timed" | "allow-practice";

export interface StylePaper {
  id: string;
  /** Confirmed choice, or undefined while none is confirmed. */
  choice?: PaperChoice;
  /** Whether keeping and reusing the paper's text is permitted (#406); undefined is unknown. */
  reusePermitted?: boolean;
  /** Whether every link to this paper and its linked material is resolved. */
  resolved: boolean;
  parts: readonly StylePart[];
}

export interface StylePart {
  /** Such as "Q3(b)". */
  id: string;
  text: string;
  /** The part's primary items. */
  primaryItemIds: readonly string[];
}

/** A part chosen as a style example: its text, and where it came from. */
export interface StyleExample {
  paperId: string;
  partId: string;
  text: string;
}

/** Whether a paper's parts may be used as style examples. Only an explicit allow qualifies. */
export function mayUseAsStyleExamples(paper: StylePaper): boolean {
  return paper.choice === "allow-practice" && paper.reusePermitted === true && paper.resolved;
}

/**
 * Up to `count` parts from usable papers. Parts that share more of the
 * question's items come first, then by paper and part ID, so a pick is stable.
 */
export function pickStyleExamples(
  papers: readonly StylePaper[],
  itemIds: readonly string[],
  count: number,
): StyleExample[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("Expected a whole number of style examples");
  }
  const wanted = new Set(itemIds);
  const candidates = papers.filter(mayUseAsStyleExamples).flatMap((paper) =>
    paper.parts
      .filter((part) => part.text.trim() !== "")
      .map((part) => ({
        paperId: paper.id,
        partId: part.id,
        text: part.text,
        shared: part.primaryItemIds.filter((id) => wanted.has(id)).length,
      })),
  );
  candidates.sort(
    (a, b) => b.shared - a.shared || compare(a.paperId, b.paperId) || compare(a.partId, b.partId),
  );
  return candidates.slice(0, count).map(({ paperId, partId, text }) => ({ paperId, partId, text }));
}

/**
 * Papers from MapStore.paperParts() for the picker. A stored "practice"
 * choice is the student's confirmed allow; "timed" and no choice are
 * withheld. Only parts whose own wording was kept (fullText) can be examples;
 * a kept wording is what reuse needs. Primary items, where known, order the
 * parts; give them by file name and part ID.
 */
export function stylePapersFromStore(
  papers: readonly StoredPaper[],
  primaryItems: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>> = new Map(),
): StylePaper[] {
  return papers.map((paper) => {
    const parts = paper.parts.flatMap((part) =>
      part.fullText === null
        ? []
        : [
            {
              id: part.id,
              text: part.fullText,
              primaryItemIds: primaryItems.get(paper.fileName)?.get(part.id) ?? [],
            },
          ],
    );
    return {
      id: paper.fileName,
      ...(paper.reservation === "practice"
        ? { choice: "allow-practice" as const }
        : paper.reservation === "timed"
          ? { choice: "save-for-timed" as const }
          : {}),
      reusePermitted: parts.length > 0,
      resolved: paper.reservation !== null,
      parts,
    };
  });
}

/** How many style examples to give the generator (C107). Throws while it is TBD. */
export function styleExampleCount(tunables: Tunables): number {
  return tunables.number("C107");
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
