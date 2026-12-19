// Whether the student read an explanation (ADR-0160). The time they spent on
// it is the only signal, and it is compared with their own pace on other
// explanations, not with a fixed reading speed. Nothing here updates ability
// or memory: it only reads what was recorded.

import { TunableNotSetError, type Tunables } from "../tunables/tunables.js";

/**
 * - `unknown`: the time spent was not recorded (a chat, or an answer given from the explanation). Not the same as not read.
 * - `unclassified`: a time is known, but no own pace or no cut-off (C120) yet to judge it by.
 */
export type ReadingSignal = "unknown" | "unclassified" | "read" | "not-read";

export interface ExplanationTime {
  /** Milliseconds between shown and moved on, or null when not known. */
  timeSpentMs: number | null;
  words: number;
}

/**
 * The student's own median time per word over their recorded explanations, or
 * null when none has a known time and some words. Computed from their data only.
 */
export function ownMsPerWord(history: readonly ExplanationTime[]): number | null {
  const rates = history
    .filter((h) => h.timeSpentMs !== null && h.words > 0)
    .map((h) => h.timeSpentMs! / h.words)
    .sort((a, b) => a - b);
  if (!rates.length) return null;
  const middle = Math.floor(rates.length / 2);
  return rates.length % 2 ? rates[middle]! : (rates[middle - 1]! + rates[middle]!) / 2;
}

/** C120, or null while it is TBD. */
export function notReadBelow(tunables: Tunables): number | null {
  try {
    return tunables.number("C120");
  } catch (error) {
    if (error instanceof TunableNotSetError) return null;
    throw error;
  }
}

/**
 * Reads one explanation against the student's own pace. `ownPace` should come
 * from their other explanations, so one is not judged by itself.
 */
export function explanationReading(
  explanation: ExplanationTime,
  ownPace: number | null,
  cutOff: number | null,
): ReadingSignal {
  if (explanation.timeSpentMs === null) return "unknown";
  if (ownPace === null || cutOff === null || explanation.words <= 0 || ownPace <= 0)
    return "unclassified";
  return explanation.timeSpentMs < cutOff * ownPace * explanation.words ? "not-read" : "read";
}

/** Words in a text, split on white space. */
export function wordCount(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}
