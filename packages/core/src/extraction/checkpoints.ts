// Resumable extraction (#137). Each model-backed step stores its validated
// output under a key derived from everything it read, so a rerun with the
// same inputs skips the step and any changed input recomputes it and every
// step downstream. Checkpoints are kept apart from the published course.
import { createHash } from "node:crypto";
import type { Tunables } from "../tunables/tunables.js";

/** Bump when a step's input or output shape changes, so old checkpoints miss. */
const CHECKPOINT_VERSION = 1;

export interface CheckpointStore {
  /** The stored output for this key, or undefined if there is none. */
  get(key: string): Promise<unknown>;
  /** Store a finished step's output. Must not leave a partial value behind. */
  put(key: string, value: unknown): Promise<void>;
  /** Forget a stored output, so the step runs again next time. */
  delete(key: string): Promise<void>;
}

export function checkpointKey(step: string, inputs: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify([CHECKPOINT_VERSION, step, inputs]))
    .digest("hex");
}

/** The values in use, so a changed tunable invalidates the steps that read it. */
export function tunablesFingerprint(tunables: Tunables): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const id of tunables.ids()) {
    try {
      values[id] = tunables.get(id);
    } catch {
      values[id] = null;
    }
  }
  return values;
}

/** In-memory checkpoints, for tests and hosts without local storage. */
export function memoryCheckpoints(): CheckpointStore & { readonly size: number } {
  const values = new Map<string, string>();
  return {
    get size() {
      return values.size;
    },
    async get(key) {
      const text = values.get(key);
      return text === undefined ? undefined : JSON.parse(text);
    },
    async put(key, value) {
      values.set(key, JSON.stringify(value));
    },
    async delete(key) {
      values.delete(key);
    },
  };
}
