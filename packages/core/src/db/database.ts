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

/** Applies every migration not yet recorded, in number order. Returns the numbers applied. */
export function migrate(db: DatabaseSync, migrationsDir: string = MIGRATIONS_DIR): number[] {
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
  const applied: number[] = [];
  for (const file of files) {
    const version = Number(file.slice(0, 4));
    if (done.has(version)) continue;
    db.exec("BEGIN");
    try {
      db.exec(readFileSync(`${migrationsDir}/${file}`, "utf8"));
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(
        version,
        file,
        utcNow(),
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
    applied.push(version);
  }
  return applied;
}
