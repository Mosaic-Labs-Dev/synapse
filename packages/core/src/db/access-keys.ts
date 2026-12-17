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
   * An extra key can go only to a learner who was issued one before. That
   * keeps the local stdio learner, who never holds a key, out of reach over
   * HTTP (ADR-0126).
   */
  issue(learnerId?: string): { learnerId: string; key: string } {
    const key = randomBytes(ACCESS_KEY_BYTES).toString("base64url");
    const now = utcNow();
    this.db.exec("SAVEPOINT issue_key");
    try {
      const learner = learnerId ?? uuidv7();
      if (learnerId && !this.hasKeys(learnerId)) {
        throw new Error("Only a learner who already holds an access key can be given another.");
      }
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
      .prepare(
        "SELECT learner_id AS learnerId FROM access_keys WHERE key_sha256 = ? AND revoked_at IS NULL",
      )
      .get(digest(key)) as { learnerId: string } | undefined;
    return row?.learnerId;
  }

  /**
   * Stop accepting a key. The row stays, marked revoked, so its learner is
   * still known to hold keys. Returns whether a live key was revoked.
   */
  revoke(key: string): boolean {
    const now = utcNow();
    return (
      this.db
        .prepare(
          "UPDATE access_keys SET revoked_at = ?, updated_at = ? WHERE key_sha256 = ? AND revoked_at IS NULL",
        )
        .run(now, now, digest(key)).changes > 0
    );
  }

  /**
   * Stop accepting every live key a learner holds. The learner, their data and
   * the revoked rows stay, as with `revoke`. Returns how many keys were revoked.
   */
  revokeLearner(learnerId: string): number {
    const now = utcNow();
    return Number(
      this.db
        .prepare(
          "UPDATE access_keys SET revoked_at = ?, updated_at = ? WHERE learner_id = ? AND revoked_at IS NULL",
        )
        .run(now, now, learnerId).changes,
    );
  }

  /** Retire HTTP access without losing the record of who was issued a key. */
  revokeAll(): void {
    const now = utcNow();
    this.db
      .prepare("UPDATE access_keys SET revoked_at = ?, updated_at = ? WHERE revoked_at IS NULL")
      .run(now, now);
  }

  /** Whether the learner was ever issued a key, revoked or not. */
  private hasKeys(learnerId: string): boolean {
    return (
      this.db.prepare("SELECT 1 FROM access_keys WHERE learner_id = ? LIMIT 1").get(learnerId) !==
      undefined
    );
  }
}
