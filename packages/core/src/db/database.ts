// Opening the SQLite store and applying migrations (ADR-0069).
//
// Uses node:sqlite, built into Node, so there is no native module to build
// (ADR-0070). Migrations are the numbered .sql files in packages/core/migrations,
// applied in order on start-up and recorded in schema_migrations.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_TUNABLES_PATH, parseTunables, Tunables } from "../tunables/tunables.js";
import { utcNow } from "./ids.js";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../migrations/", import.meta.url));

// SQLite can bypass its busy handler when two readers try to promote their
// locks. Only retry the WAL transition, before any application writes (ADR-0083).
function enableWal(db: DatabaseSync) {
  const defaults = new Tunables(parseTunables(readFileSync(DEFAULT_TUNABLES_PATH, "utf8")));
  const waitMs = defaults.number("C70");
  const deadline = performance.now() + waitMs;
  const sleeper = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
  const SQLITE_BUSY = 5; // Primary result code in the low byte (A13).
  for (;;) {
    try {
      const row = db.prepare("PRAGMA journal_mode = WAL").get();
      if (row?.journal_mode !== "wal") throw new Error("Could not enable SQLite WAL mode");
      break;
    } catch (error) {
      const code = (error as { errcode?: number }).errcode;
      if (code === undefined || (code & 0xff) !== SQLITE_BUSY || performance.now() >= deadline) {
        throw error;
      }
      // Yield for SQLite's initial busy-handler delay (C70), without spinning.
      Atomics.wait(sleeper, 0, 0, 1);
    }
  }
  // Install the native handler after the WAL switch so the waits cannot stack.
  db.exec(`PRAGMA busy_timeout = ${waitMs}`);
}

/** Open and migrate a named store, a private temporary store ("") or ":memory:". */
export function openDatabase(path: string, migrationsDir: string = MIGRATIONS_DIR): DatabaseSync {
  // Opening can create a file and WAL setup can change an existing header.
  const files = migrationFiles(migrationsDir);
  const db = new DatabaseSync(path);
  try {
    if (path !== "" && path !== ":memory:") enableWal(db);
    db.exec("PRAGMA foreign_keys = ON");
    // Clear deleted content, including tables dropped during migration (#252).
    db.exec("PRAGMA secure_delete = ON");
    migrateFiles(db, migrationsDir, files);
    return db;
  } catch (error) {
    try {
      db.close();
    } catch {
      // Preserve the startup failure even if SQLite also reports a close error.
    }
    throw error;
  }
}

/**
 * Applies every migration not yet recorded, in number order, and returns the
 * numbers applied. Refuses a pending file numbered below the highest recorded
 * version before running any SQL (ADR-0148).
 */
export function migrate(db: DatabaseSync, migrationsDir: string = MIGRATIONS_DIR): number[] {
  if (db.isTransaction) throw new Error("Cannot migrate inside a transaction");
  return migrateFiles(db, migrationsDir, migrationFiles(migrationsDir));
}

function migrateFiles(
  db: DatabaseSync,
  migrationsDir: string,
  files: ReadonlyMap<number, string>,
): number[] {
  // DROP TABLE can cascade through a parent's children. SQLite ignores changes
  // to foreign_keys inside a transaction, so suspend it before BEGIN (ADR-0076).
  const foreignKeys = db.prepare("PRAGMA foreign_keys").get()?.foreign_keys;
  if (foreignKeys) db.exec("PRAGMA foreign_keys = OFF");
  try {
    return applyMigrations(db, migrationsDir, files);
  } finally {
    if (foreignKeys) db.exec("PRAGMA foreign_keys = ON");
  }
}

// A recorded number cannot distinguish two files. Check the whole directory
// before creating the ledger or applying even the first pending migration.
function migrationFiles(migrationsDir: string): Map<number, string> {
  const files = readdirSync(migrationsDir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort();
  const versions = new Map<number, string>();
  for (const file of files) {
    const version = Number(file.slice(0, 4));
    const other = versions.get(version);
    if (other !== undefined) {
      throw new Error(`Duplicate migration version ${version}: ${other} and ${file}`);
    }
    versions.set(version, file);
  }
  return versions;
}

function applyMigrations(
  db: DatabaseSync,
  migrationsDir: string,
  files: ReadonlyMap<number, string>,
): number[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  ) STRICT`);
  const recorded = db.prepare("SELECT version FROM schema_migrations WHERE version = ?");
  const latest = db.prepare("SELECT MAX(version) AS highest FROM schema_migrations");
  const highest = () => latest.get()?.highest as number | null;
  // Pending files sort before any later ones, so checking the lowest pending
  // file refuses the whole run before the first BEGIN (ADR-0148).
  for (const [version, file] of files) {
    // Read the highest version first. Versions are only ever added, so if this
    // file is still unrecorded afterwards it was also unrecorded then, and a
    // competing opener that commits several versions meanwhile can't look like
    // a gap.
    const before = highest();
    if (recorded.get(version)) continue;
    assertNotBelowRecorded(version, file, before);
    break;
  }
  const applied: number[] = [];
  for (const [version, file] of files) {
    if (recorded.get(version)) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      // A competing opener may have committed while this connection waited.
      if (recorded.get(version)) {
        db.exec("COMMIT");
        continue;
      }
      // Or committed a higher version from a newer file set.
      assertNotBelowRecorded(version, file, highest());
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
      if (error instanceof MigrationOrderError) throw error;
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
    applied.push(version);
  }
  return applied;
}

/** A pending migration is numbered below a version this database already recorded. */
export class MigrationOrderError extends Error {
  readonly file: string;
  readonly version: number;
  readonly highestRecorded: number;

  constructor(file: string, version: number, highestRecorded: number) {
    super(
      `Migration ${file} (version ${version}) is below version ${highestRecorded}, ` +
        `the highest already applied to this database. The file was not run ` +
        `and the recorded migrations are unchanged. ` +
        `Keep the database file and return to the previous Vanilla version. ` +
        `The migration must be renumbered above ${highestRecorded} before release ` +
        `(see "Migration order" in packages/core/src/db/README.md).`,
    );
    this.name = "MigrationOrderError";
    this.file = file;
    this.version = version;
    this.highestRecorded = highestRecorded;
  }
}

// Running a late lower file after higher ones can give a different schema or
// data from a fresh install with the same recorded versions (#505, ADR-0148).
function assertNotBelowRecorded(version: number, file: string, highest: number | null) {
  if (highest !== null && version < highest) {
    throw new MigrationOrderError(file, version, highest);
  }
}
