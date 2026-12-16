import assert from "node:assert/strict";
import {
  chmodSync,
  constants,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { desktopStorage, StorageError } from "../storage.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "vanilla-paths-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const web = join(root, "first copy", "packages", "web");
  const profile = join(root, "profile");
  mkdirSync(web, { recursive: true });
  return {
    root,
    web,
    profile,
    legacy: join(web, ".data"),
    select: (env = {}) => desktopStorage(env, web, profile),
  };
}

test("replacing the extracted source reopens the same two records in this user's profile", (t) => {
  const { root, web, profile, select } = fixture(t);
  const storage = select({ SYNAPSE_DB_PATH: "" });
  assert.equal(storage.dir, join(profile, "study"));
  assert.equal(storage.path, join(storage.dir, "synapse.db"));
  assert.deepEqual(readdirSync(storage.dir), []);
  if (process.platform !== "win32")
    assert.equal(lstatSync(storage.dir).mode & (constants.S_IRWXG | constants.S_IRWXO), 0);
  writeFileSync(join(storage.dir, "dev.json"), "course");
  writeFileSync(storage.path, "attempts");
  const replacement = join(root, "next copy", "packages", "web");
  mkdirSync(replacement, { recursive: true });
  const next = desktopStorage({}, replacement, profile);
  assert.equal(readFileSync(join(next.dir, "dev.json"), "utf8"), "course");
  assert.equal(readFileSync(next.path, "utf8"), "attempts");
  assert.deepEqual(readdirSync(web), []);
  assert.deepEqual(readdirSync(replacement), []);
  assert.deepEqual(readdirSync(desktopStorage({}, web, join(root, "other profile")).dir), []);
});

test("a legacy course or an interrupted browser upload resumes in place", (t) => {
  const { legacy, profile, select } = fixture(t);
  mkdirSync(legacy);
  writeFileSync(join(legacy, "synapse.db"), "checkpoints");
  const local = { dir: legacy, path: join(legacy, "synapse.db"), legacy: true };
  assert.deepEqual(select(), local);
  writeFileSync(join(legacy, "dev.json"), "course");
  writeFileSync(join(legacy, "synapse.db-wal"), "recent work");
  assert.deepEqual(select(), local);
  assert.equal(existsSync(profile), false);
  assert.equal(readFileSync(local.path + "-wal", "utf8"), "recent work");
});

test("an empty legacy folder is ignored, but competing records require an explicit choice", (t) => {
  const { legacy, select } = fixture(t);
  mkdirSync(legacy);
  const profile = select();
  writeFileSync(profile.path, "progress");
  assert.deepEqual(select(), profile);
  writeFileSync(join(legacy, "dev.json"), "browser course");
  assert.throws(() => select(), /Both .* contain records/);
  assert.deepEqual(select({ SYNAPSE_DATA_DIR: profile.dir }), profile);
  assert.deepEqual(select({ SYNAPSE_DATA_DIR: ".data" }), {
    dir: legacy,
    path: join(legacy, "synapse.db"),
  });
  assert.equal(readFileSync(profile.path, "utf8"), "progress");
  assert.equal(readFileSync(join(legacy, "dev.json"), "utf8"), "browser course");
});

test("an explicit override keeps both original bases, including a database-only setting", (t) => {
  const { legacy, web, profile, select } = fixture(t);
  const dir = join(web, "custom");
  assert.deepEqual(select({ SYNAPSE_DATA_DIR: "custom" }), { dir, path: join(dir, "synapse.db") });
  assert.deepEqual(select({ SYNAPSE_DB_PATH: "practice.db" }), {
    dir: legacy,
    path: join(web, "practice.db"),
  });
  assert.deepEqual(select({ SYNAPSE_DATA_DIR: dir, SYNAPSE_DB_PATH: "practice.db" }), {
    dir,
    path: join(web, "practice.db"),
  });
  assert.equal(select({ SYNAPSE_DB_PATH: ":memory:" }).path, ":memory:");
  assert.throws(() => select({ SYNAPSE_DATA_DIR: "" }), StorageError);
  assert.equal(existsSync(profile), false);
});

test("a dangling or linked record cannot redirect the store", (t) => {
  const { web, select } = fixture(t);
  const { dir, path } = select();
  const other = join(web, "other");
  writeFileSync(other, "private");
  linkSync(other, path);
  assert.throws(() => select(), StorageError);
  assert.equal(readFileSync(other, "utf8"), "private");
  rmSync(path);
  writeFileSync(path, "progress");
  if (process.platform !== "win32") {
    for (const name of ["dev.json", "synapse.db-wal", "synapse.db-shm", "synapse.db-journal"]) {
      symlinkSync(join(web, "missing"), join(dir, name));
      assert.throws(() => select(), StorageError);
      rmSync(join(dir, name));
    }
  }
});

test("linked folders and orphaned sidecars never start a fresh course", (t) => {
  const { legacy, profile, root, select } = fixture(t);
  const other = join(root, "other");
  mkdirSync(other);
  for (const location of [legacy, profile]) {
    symlinkSync(other, location, "junction");
    assert.throws(() => select(), StorageError);
    rmSync(location);
  }
  symlinkSync(other, legacy, "junction");
  assert.throws(() => select({ SYNAPSE_DATA_DIR: join(legacy, "child") }), StorageError);
  rmSync(legacy);
  assert.deepEqual(readdirSync(other), []);
  const { dir, path } = select();
  writeFileSync(path + "-wal", "recent work");
  assert.throws(() => select(), StorageError);
  if (process.platform !== "win32") {
    rmSync(path + "-wal");
    chmodSync(dir, constants.S_IRWXU | constants.S_IRGRP);
    assert.throws(() => select(), StorageError);
  }
});
