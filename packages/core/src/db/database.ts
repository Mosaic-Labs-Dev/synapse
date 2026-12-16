// Opening the SQLite store and applying migrations (ADR-0069).
//
// Uses node:sqlite, built into Node, so there is no native module to build
// (ADR-0070). Migrations are the numbered .sql files in packages/core/migrations,
// applied in order on start-up and recorded in schema_migrations.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { utcNow } from "./ids.js";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../migrations/", import.meta.url));

/** Opens (or creates) the store at `path`, or in memory for ":memory:", and migrates it. */
export function openDatabase(path: string, migrationsDir: string = MIGRATIONS_DIR): DatabaseSync {
  const db = new DatabaseSync(path);
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db, migrationsDir);
  return db;
}

/** Applies pending migrations in order and returns their numbers. Rejects late lower versions. */
export function migrate(db: DatabaseSync, migrationsDir: string = MIGRATIONS_DIR): number[] {
  // DROP TABLE can cascade through a parent's children. SQLite ignores changes
  // to foreign_keys inside a transaction, so suspend it before BEGIN (ADR-0076).
  if (db.isTransaction) throw new Error("Cannot migrate inside a transaction");
  const foreignKeys = db.prepare("PRAGMA foreign_keys").get()?.foreign_keys;
  if (foreignKeys) db.exec("PRAGMA foreign_keys = OFF");
  try {
    return applyMigrations(db, migrationsDir);
  } finally {
    if (foreignKeys) db.exec("PRAGMA foreign_keys = ON");
  }
}

function applyMigrations(db: DatabaseSync, migrationsDir: string): number[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  ) STRICT`);
  const done = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map(
      (r) => r.version,
    ),
  );
  const files = readdirSync(migrationsDir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort();
  const latest = db.prepare("SELECT MAX(version) AS highest FROM schema_migrations");
  const applied: number[] = [];
  for (const file of files) {
    const version = Number(file.slice(0, 4));
    if (done.has(version)) continue;
    db.exec("BEGIN");
    try {
      // Check the ledger in this transaction before running the file's SQL.
      const { highest } = latest.get() as { highest: number | null };
      if (highest !== null && version < highest) {
        throw new Error(`version ${version} is below the highest applied version ${highest}`);
      }
      db.exec(readFileSync(`${migrationsDir}/${file}`, "utf8"));
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(
        version,
        file,
        utcNow(),
      );
      const violation = db.prepare("PRAGMA foreign_key_check").get();
      if (violation) throw new Error(`FOREIGN KEY constraint failed in ${violation.table}`);
      db.exec("COMMIT");
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
    applied.push(version);
  }
  return applied;
}
