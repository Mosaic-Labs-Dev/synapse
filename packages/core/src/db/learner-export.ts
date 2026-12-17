// Exporting one learner's rows to a file and importing them on another machine (#151).
//
// The export holds only rows whose learner_id is the learner's own (ADR-0006),
// from every table in the store, and the list of migrations the store had.
// Import refuses a file from a different schema rather than writing old or new
// rows into tables they were not made for.

import { readFileSync, writeFileSync } from "node:fs";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { utcNow } from "./ids.js";

export const LEARNER_EXPORT_FORMAT = "synapse-learner-export";

const cell = z.union([z.string(), z.number(), z.null()]);
const migration = z.object({ version: z.number().int(), name: z.string() }).strict();

/** One learner's data as written to an export file. */
export const LearnerExport = z
  .object({
    format: z.literal(LEARNER_EXPORT_FORMAT),
    version: z.literal(1),
    exportedAt: z.string(),
    learnerId: z.string().min(1),
    migrations: z.array(migration),
    tables: z.record(z.string(), z.array(z.record(z.string(), cell))),
  })
  .strict();
export type LearnerExport = z.infer<typeof LearnerExport>;

/** Thrown when an export file was written by a store on another schema. */
export class SchemaMismatchError extends Error {
  constructor(
    readonly expected: string[],
    readonly found: string[],
  ) {
    super(
      `The export was made with migrations [${found.join(", ")}] but this store has ` +
        `[${expected.join(", ")}]. Import it with the same version of the app that exported it.`,
    );
    this.name = "SchemaMismatchError";
  }
}

/** Every row the store holds for the learner, table by table, ordered by ID. */
export function exportLearner(db: DatabaseSync, learnerId: string): LearnerExport {
  // Pin one SQLite snapshot for the schema, migration ledger and all rows.
  // A savepoint also preserves a caller's transaction.
  db.exec("SAVEPOINT export_learner");
  try {
    const file = readLearner(db, learnerId);
    db.exec("RELEASE export_learner");
    return file;
  } catch (error) {
    db.exec("ROLLBACK TO export_learner; RELEASE export_learner");
    throw error;
  }
}

function readLearner(db: DatabaseSync, learnerId: string): LearnerExport {
  const tables: LearnerExport["tables"] = {};
  for (const table of learnerTables(db)) {
    const key = table === "learners" ? "id" : "learner_id";
    const rows = db
      .prepare(`SELECT * FROM "${table}" WHERE "${key}" = ? ORDER BY id`)
      .all(learnerId) as Record<string, unknown>[];
    tables[table] = rows.map((row) => checkedRow(table, row));
  }
  if (tables.learners!.length === 0) throw new Error(`No learner ${learnerId} in this store`);
  return {
    format: LEARNER_EXPORT_FORMAT,
    version: 1,
    exportedAt: utcNow(),
    learnerId,
    migrations: migrations(db),
    tables,
  };
}

/**
 * Adds an exported learner to this store, all or nothing. Refuses a file from
 * another schema, a learner who is already here, and rows for anyone else.
 * Returns the ID to select on the destination machine.
 */
export function importLearner(db: DatabaseSync, data: unknown): string {
  const file = LearnerExport.parse(data);
  if (db.isTransaction) throw new Error("Cannot import inside a transaction");
  db.exec("BEGIN IMMEDIATE");
  try {
    const tables = validateImport(db, file);
    // Rows can arrive in any table order; foreign keys are checked at COMMIT.
    db.exec("PRAGMA defer_foreign_keys = ON");
    for (const table of tables) {
      const columns = columnsOf(db, table);
      for (const row of file.tables[table]!) {
        if (table !== "learners" && row.learner_id !== file.learnerId) {
          throw new Error(`A row in ${table} belongs to another learner`);
        }
        const names = Object.keys(row);
        const unknown = names.filter((name) => !columns.includes(name));
        if (unknown.length > 0)
          throw new Error(`Unknown columns in ${table}: ${unknown.join(", ")}`);
        if (names.length !== columns.length) throw new Error(`Missing columns in ${table}`);
        const list = names.map((name) => `"${name}"`).join(", ");
        const params = names.map(() => "?").join(", ");
        db.prepare(`INSERT INTO "${table}" (${list}) VALUES (${params})`).run(
          ...names.map((name) => row[name] as SQLInputValue),
        );
      }
    }
    db.exec("COMMIT");
    return file.learnerId;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

function validateImport(db: DatabaseSync, file: LearnerExport): string[] {
  const label = (m: { version: number; name: string }) => `${m.version} ${m.name}`;
  const expected = migrations(db).map(label);
  const found = file.migrations.map(label);
  if (expected.join("\n") !== found.join("\n")) throw new SchemaMismatchError(expected, found);

  const tables = learnerTables(db);
  const extra = Object.keys(file.tables).filter((t) => !tables.includes(t));
  if (extra.length > 0) throw new Error(`Unknown tables in the export: ${extra.join(", ")}`);
  const missing = tables.filter((table) => !Object.hasOwn(file.tables, table));
  if (missing.length > 0) throw new Error(`Missing tables in the export: ${missing.join(", ")}`);
  if (file.tables.learners?.length !== 1 || file.tables.learners[0]!.id !== file.learnerId) {
    throw new Error("The export must hold exactly its own learner row");
  }
  if (db.prepare("SELECT 1 FROM learners WHERE id = ?").get(file.learnerId)) {
    throw new Error(`Learner ${file.learnerId} is already in this store`);
  }
  return tables;
}

/** Writes the learner's export as JSON, readable only by the file's owner where the OS allows. */
export function exportLearnerFile(db: DatabaseSync, learnerId: string, path: string): void {
  writeFileSync(path, `${JSON.stringify(exportLearner(db, learnerId), null, 2)}\n`, {
    mode: 0o600,
    flag: "wx",
  });
}

/** Reads an export file written by `exportLearnerFile` and imports it. */
export function importLearnerFile(db: DatabaseSync, path: string): string {
  return importLearner(db, JSON.parse(readFileSync(path, "utf8")));
}

// Every table except the migration ledger, which must key its rows by learner.
function learnerTables(db: DatabaseSync): string[] {
  const names = (
    db
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' " +
          "AND name <> 'schema_migrations' ORDER BY name",
      )
      .all() as { name: string }[]
  ).map((r) => r.name);
  for (const name of names) {
    if (name !== "learners" && !columnsOf(db, name).includes("learner_id")) {
      throw new Error(`Table ${name} has no learner_id, so it cannot be exported per learner`);
    }
  }
  return names;
}

function columnsOf(db: DatabaseSync, table: string): string[] {
  return (db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map(
    (c) => c.name,
  );
}

function migrations(db: DatabaseSync): { version: number; name: string }[] {
  return db.prepare("SELECT version, name FROM schema_migrations ORDER BY version").all() as {
    version: number;
    name: string;
  }[];
}

function checkedRow(
  table: string,
  row: Record<string, unknown>,
): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  for (const [name, value] of Object.entries(row)) {
    if (value !== null && typeof value !== "string" && typeof value !== "number") {
      throw new Error(`${table}.${name} holds a value that cannot be exported as JSON`);
    }
    out[name] = value;
  }
  return out;
}
