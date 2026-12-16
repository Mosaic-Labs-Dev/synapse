// Private access keys for a self-hosted MCP server (ADR-0062, ADR-0068).
// Each key belongs to one student (ADR-0126). The store keeps only a SHA-256
// digest; the key itself is shown once, when it is issued.

import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { utcNow, uuidv7 } from "./ids.js";

/** Random bytes per key (A28): 256 bits, above OWASP's 64-bit minimum. */
export const ACCESS_KEY_BYTES = 32;

function digest(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export class AccessKeys {
  constructor(private readonly db: DatabaseSync) {}

  /**
   * Issue a new key. With no learner, a new learner is created for it.
   * Returns the key in plain text: it is not stored and can't be shown again.
   */
  issue(learnerId?: string): { learnerId: string; key: string } {
    const key = randomBytes(ACCESS_KEY_BYTES).toString("base64url");
    const now = utcNow();
    this.db.exec("SAVEPOINT issue_key");
    try {
      const learner = learnerId ?? uuidv7();
      if (!learnerId) {
        this.db
          .prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)")
          .run(learner, now, now);
      }
      this.db
        .prepare(
          `INSERT INTO access_keys (id, learner_id, key_sha256, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(uuidv7(), learner, digest(key), now, now);
      this.db.exec("RELEASE issue_key");
      return { learnerId: learner, key };
    } catch (error) {
      this.db.exec("ROLLBACK TO issue_key; RELEASE issue_key");
      throw error;
    }
  }

  /** The student a key belongs to, or undefined for an unknown or empty key. */
  learnerFor(key: string): string | undefined {
    if (!key) return undefined;
    const row = this.db
      .prepare("SELECT learner_id AS learnerId FROM access_keys WHERE key_sha256 = ?")
      .get(digest(key)) as { learnerId: string } | undefined;
    return row?.learnerId;
  }

  /** Stop accepting a key. Returns whether a key was removed. */
  revoke(key: string): boolean {
    return (
      this.db.prepare("DELETE FROM access_keys WHERE key_sha256 = ?").run(digest(key)).changes > 0
    );
  }
}
