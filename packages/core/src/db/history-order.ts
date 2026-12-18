import type { DatabaseSync } from "node:sqlite";

/** ADR-0089. Existing UTC times and IDs break ties only for pre-upgrade rows.
 * The ledger can change on an open connection during a populated upgrade. */
export function historyOrder(
  db: DatabaseSync,
  table: "questions" | "answers" | "notes",
  direction: "ASC" | "DESC",
): string {
  const migrated = db
    .prepare("SELECT 1 FROM schema_migrations WHERE name = '0078_chat_event_order.sql'")
    .get();
  const legacy = `${table}.created_at ${direction}, ${table}.id ${direction}`;
  if (!migrated) return legacy;
  const older = direction === "ASC" ? "FIRST" : "LAST";
  return `${table}.event_position ${direction} NULLS ${older}, ${legacy}`;
}
