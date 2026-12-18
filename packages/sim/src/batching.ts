// Batched selection with refill latency (#469, ADR-0037).
//
// In the MCP app the AI writes questions in batches and is woken to write the
// next batch while a few are left. This module holds the inputs for simulating
// that. No value is built in: batch size, refill point and latency are given
// per run (C27, C28 and the latency are measured by #383).

/**
 * When the selector picks the items of a batch.
 * - `write-time`: when the batch is written; questions are shown in that order.
 * - `show-time`: the batch adds items to a prepared pool, and when a question
 *   is shown the selector picks among the pool with fresh scores.
 */
export const BATCH_MODES = ["write-time", "show-time"] as const;
export type BatchMode = (typeof BATCH_MODES)[number];

export interface Batching {
  mode: BatchMode;
  /** Questions per batch (C28). */
  size: number;
  /** A refill starts once this many prepared questions or fewer are left (C27). */
  refillAt: number;
  /**
   * Minutes from the refill trigger until the batch is ready: a measured or
   * drawn sample, resampled uniformly. Its own sample for each batch size, so
   * size and refill point can be swept together.
   */
  latencyMinutes: readonly number[];
}

/** The latency samples by batch size, as given on the command line. */
export type LatencyBySize = Record<string, readonly number[]>;

/** Reads the CLI's --latency: a JSON object from batch size to a sample of minutes. */
export function parseLatency(text: string): LatencyBySize {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error('--latency must be a JSON object like {"3":[0.2,0.5]}');
  }
  const result: LatencyBySize = {};
  for (const [size, sample] of Object.entries(parsed)) {
    if (!isWhole(Number(size), 1)) {
      throw new Error(`--latency: ${size} is not a batch size (a whole number from 1)`);
    }
    if (
      !Array.isArray(sample) ||
      sample.length === 0 ||
      !sample.every((m) => typeof m === "number" && Number.isFinite(m) && m >= 0)
    ) {
      throw new Error(`--latency: size ${size} needs a non-empty list of minutes, each 0 or more`);
    }
    result[String(Number(size))] = sample as number[];
  }
  return result;
}

/** Every combination of modes, sizes and refill points, each with its size's latency. */
export function batchingGrid(
  modes: readonly string[],
  sizes: readonly number[],
  refillPoints: readonly number[],
  latency: LatencyBySize,
): Batching[] {
  const grid: Batching[] = [];
  for (const mode of modes) {
    if (!(BATCH_MODES as readonly string[]).includes(mode)) {
      throw new Error(`--batch-mode must be one of ${BATCH_MODES.join(", ")}`);
    }
    for (const size of sizes) {
      const latencyMinutes = latency[String(size)];
      if (!latencyMinutes) throw new Error(`--latency has no sample for batch size ${size}`);
      for (const refillAt of refillPoints) {
        const batching = { mode: mode as BatchMode, size, refillAt, latencyMinutes };
        validateBatching(batching);
        grid.push(batching);
      }
    }
  }
  return grid;
}

export function validateBatching(b: Batching): void {
  if (!isWhole(b.size, 1)) throw new RangeError("batch size must be a whole number from 1");
  if (!isWhole(b.refillAt, 0) || b.refillAt >= b.size) {
    throw new RangeError("refill point must be a whole number from 0 to batch size − 1");
  }
  if (
    b.latencyMinutes.length === 0 ||
    !b.latencyMinutes.every((m) => Number.isFinite(m) && m >= 0)
  ) {
    throw new RangeError("latency needs a non-empty sample of minutes, each 0 or more");
  }
}

function isWhole(n: number, min: number): boolean {
  return Number.isInteger(n) && n >= min;
}

/** What batching cost in a run. */
export interface BatchStats {
  /** Minutes the student had no question to answer; part of minutes studied. */
  waitingMinutes: number;
  /** Batches written (AI turns). */
  refills: number;
  /** Prepared questions written. */
  prepared: number;
  /** Prepared questions never shown: discarded at the end of a session. */
  unshown: number;
  /** Questions shown from a batch. */
  shown: number;
  /**
   * Shown questions whose item is not the item the rule would pick at show
   * time on posterior means (no sampling noise).
   */
  stale: number;
}

export function emptyBatchStats(): BatchStats {
  return { waitingMinutes: 0, refills: 0, prepared: 0, unshown: 0, shown: 0, stale: 0 };
}
