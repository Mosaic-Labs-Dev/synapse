import {
  closeSync,
  constants,
  copyFileSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  unlinkSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";

function checkSidecars(path: string) {
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    if (lstatSync(path + suffix, { throwIfNoEntry: false })) {
      throw new Error(
        "SQLite side files remain. Stop all apps using the database before moving it.",
      );
    }
  }
}

/** Offline only. Closing the last connection checkpoints the WAL (ADR-0069). */
export function moveDatabase(db: DatabaseSync, destination: string): void {
  const source = db.location();
  if (!source || db.isTransaction)
    throw new Error("Choose a file database with no active transaction.");
  const target = resolve(destination);
  if (lstatSync(target, { throwIfNoEntry: false })) throw new Error("Destination already exists.");
  checkSidecars(target);

  db.close();
  checkSidecars(source);
  const before = lstatSync(source, { bigint: true });
  if (!before.isFile()) throw new Error("Choose a regular database file.");

  // A move can cross volumes. Keep the original until the copy is durable.
  mkdirSync(dirname(target), { recursive: true, mode: constants.S_IRWXU });
  copyFileSync(source, target, constants.COPYFILE_EXCL);
  const file = openSync(target, "r+");
  try {
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
  checkSidecars(target);
  checkSidecars(source);
  const after = lstatSync(source, { bigint: true });
  if (before.ino !== after.ino || before.ctimeNs !== after.ctimeNs) {
    throw new Error("Database changed during the move. The original was kept.");
  }
  unlinkSync(source);
}
