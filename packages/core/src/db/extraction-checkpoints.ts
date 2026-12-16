// Extraction checkpoints in the SQLite store (ADR-0069, #137). One learner's
// rows only; each write is a single statement, so a crash leaves either the
// whole step output or none.
import type { DatabaseSync } from "node:sqlite";
import type { CheckpointStore } from "../extraction/checkpoints.js";
import { utcNow, uuidv7 } from "./ids.js";

export class ExtractionCheckpoints implements CheckpointStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly learnerId: string,
  ) {}

  async get(key: string): Promise<unknown> {
    const row = this.db
      .prepare("SELECT output FROM extraction_checkpoints WHERE learner_id = ? AND step_key = ?")
      .get(this.learnerId, key) as { output: string } | undefined;
    return row ? JSON.parse(row.output) : undefined;
  }

  async put(key: string, value: unknown): Promise<void> {
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO extraction_checkpoints (id, learner_id, step_key, output, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (learner_id, step_key)
         DO UPDATE SET output = excluded.output, updated_at = excluded.updated_at`,
      )
      .run(uuidv7(), this.learnerId, key, JSON.stringify(value), now, now);
  }

  async delete(key: string): Promise<void> {
    this.db
      .prepare("DELETE FROM extraction_checkpoints WHERE learner_id = ? AND step_key = ?")
      .run(this.learnerId, key);
  }
}
