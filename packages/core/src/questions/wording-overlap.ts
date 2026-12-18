// Wording overlap between a past-paper part and a generated question (#100,
// #158, ADR-0044). The measure is source-token coverage from the C31 note
// (docs/research/400-isomorph-wording-overlap.md): the share of the source's
// tokens, counted with repeats, that also appear in the candidate.
//
// A full copy is always rejected. Anything else needs a bound, and no bound
// is validated yet (C31, C115), so a missing bound gives "unavailable" and
// the caller withholds the question rather than serving it unchecked.

import { TunableNotSetError, type Tunables } from "../tunables/tunables.js";

/** NFKC, lower case, then maximal runs of Unicode letters, marks or numbers. */
export function wordingTokens(text: string): string[] {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}

/** How many of the source's tokens the candidate covers. Null when either has no words. */
export function sourceCoverage(
  source: string,
  candidate: string,
): { matched: number; total: number } | null {
  const from = wordingTokens(source);
  const into = wordingTokens(candidate);
  if (from.length === 0 || into.length === 0) return null;
  const left = new Map<string, number>();
  for (const token of from) left.set(token, (left.get(token) ?? 0) + 1);
  let matched = 0;
  for (const token of into) {
    const count = left.get(token) ?? 0;
    if (count > 0) {
      matched++;
      left.set(token, count - 1);
    }
  }
  return { matched, total: from.length };
}

export type OverlapVerdict = "distinct" | "overlaps" | "unavailable";

/**
 * Checks `candidate` against `source`. Full coverage overlaps whatever the
 * bound. Otherwise the coverage must be strictly below `bound`; a null bound
 * or a text with no words is "unavailable", never a pass.
 */
export function checkWordingOverlap(
  source: string,
  candidate: string,
  bound: number | null,
): OverlapVerdict {
  const coverage = sourceCoverage(source, candidate);
  if (coverage === null) return "unavailable";
  if (coverage.matched === coverage.total) return "overlaps";
  if (bound === null) return "unavailable";
  return coverage.matched < bound * coverage.total ? "distinct" : "overlaps";
}

/** A number tunable, or null while it is TBD. */
export function optionalNumber(tunables: Tunables, id: string): number | null {
  try {
    return tunables.number(id);
  } catch (error) {
    if (error instanceof TunableNotSetError) return null;
    throw error;
  }
}
