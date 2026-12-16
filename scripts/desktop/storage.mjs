// Select paths only. The shared store still owns the file formats and SQLite.
import { constants, lstatSync, mkdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";

// Only these fixed messages may be displayed by the host. Native filesystem
// exceptions can include a private path and stay inside the utility process.
export class StorageError extends Error {}

function unsafe() {
  throw new StorageError(
    "Check the course folder and database. Use private folders and ordinary files owned by your account. Links are unsupported. Keep the original files together.",
  );
}

function inspect(path, directory) {
  // An override can be nested below a link even when its leaf does not yet
  // exist. Trust the OS home and temporary roots, which can be redirected.
  if (directory) {
    let parent = dirname(path);
    while (parent !== dirname(parent) && parent !== homedir() && parent !== tmpdir()) {
      if (lstatSync(parent, { throwIfNoEntry: false })?.isSymbolicLink()) unsafe();
      parent = dirname(parent);
    }
  }
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return;
  // lstat also catches dangling symlinks and Windows directory junctions.
  if (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) unsafe();
  if (process.platform !== "win32" && stat.uid !== process.geteuid()) unsafe();
  return stat;
}

function hasRecords({ dir, path }) {
  inspect(dir, true);
  const course = inspect(join(dir, "dev.json"), false);
  if (path === ":memory:") return Boolean(course);
  if (dirname(path) !== dir && !inspect(dirname(path), true)) unsafe();
  const database = inspect(path, false);
  // Check every sidecar even if the course already exists. The database can
  // also be the only record after an interrupted extraction.
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    if (inspect(path + suffix, false) && !database) unsafe();
  }
  return Boolean(course || database);
}

export function desktopStorage(env, web, userData, { readOnly = false } = {}) {
  const { SYNAPSE_DATA_DIR: folder, SYNAPSE_DB_PATH: database } = env;
  if (folder === "") throw new StorageError("Choose a data directory or unset SYNAPSE_DATA_DIR.");
  const dir = resolve(web, folder ?? ".data");
  const path = database || join(dir, "synapse.db");
  const configured = { dir, path: path === ":memory:" ? path : resolve(web, path) };
  const local = hasRecords(configured);
  // Either override preserves the original pair of defaults and the web
  // working directory. Never move just the JSON or just the database.
  if (folder || database) {
    if (!readOnly) mkdirSync(dir, { recursive: true, mode: constants.S_IRWXU });
    return configured;
  }

  const parent = inspect(userData, true);
  if (
    parent &&
    process.platform !== "win32" &&
    parent.mode & (constants.S_IWGRP | constants.S_IWOTH)
  )
    unsafe();
  const study = join(userData, "study");
  const profile = { dir: study, path: join(study, "synapse.db") };
  const saved = hasRecords(profile);
  if (local && saved) {
    throw new StorageError(
      "Both packages/web/.data and the Vanilla profile's study folder contain records. Close both apps. Set SYNAPSE_DATA_DIR in .env to the full path of the folder you want. Keep each database with its own course.",
    );
  }
  if (local) return { ...configured, legacy: true };

  if (!readOnly) mkdirSync(study, { recursive: true, mode: constants.S_IRWXU });
  const stat = inspect(study, true);
  const shared = constants.S_IRWXG | constants.S_IRWXO;
  if (!stat || (process.platform !== "win32" && stat.mode & shared)) unsafe();
  return profile;
}
