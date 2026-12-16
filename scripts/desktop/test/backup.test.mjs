import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  constants,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { backupStudy, desktopProfile } from "../backup.mjs";
import { desktopStorage, StorageError } from "../storage.mjs";

const record = JSON.stringify({
  learner: { studentId: "dev", abilities: {}, fsrs: {}, tunableOverrides: {} },
  map: { items: [{ id: "item", label: "Test item" }], edges: [], learnTogether: [] },
  queue: [],
  profile: "Test course",
});
const yes = () => true;
const migrations = join(import.meta.dirname, "../../../packages/core/migrations");
const files = readdirSync(migrations)
  .filter((name) => /^\d{4}_.+\.sql$/.test(name))
  .sort();

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "vanilla-backup-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const web = join(root, "packages", "web");
  const home = join(root, "home");
  const userData = join(root, "profile");
  mkdirSync(web, { recursive: true });
  mkdirSync(home, { mode: constants.S_IRWXU });
  const env = join(root, ".env");
  writeFileSync(env, "SYNAPSE_LLM_PROVIDER=openai\n");
  return { root, web, home, userData, env };
}

function seed(dir, path) {
  writeFileSync(join(dir, "dev.json"), record);
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=OFF; CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL) STRICT",
  );
  for (const name of files) {
    db.exec(readFileSync(join(migrations, name), "utf8"));
    db.prepare("INSERT INTO schema_migrations VALUES (?, ?, ?)").run(
      Number.parseInt(name, 10),
      name,
      new Date().toISOString(),
    );
  }
  db.exec("PRAGMA foreign_keys=ON");
  db.exec("INSERT INTO learners VALUES ('test', 'created', 'updated')");
  db.exec(
    "INSERT INTO pending_lessons VALUES ('lesson','test','course',1,0,'item','pending','digest','created','updated')",
  );
  return db;
}

test("the Windows profile follows Electron appData and productName", () => {
  assert.equal(
    desktopProfile("win32", { APPDATA: "C:\\User\\Roaming" }, "unused"),
    "C:\\User\\Roaming\\Vanilla",
  );
  assert.throws(() => desktopProfile("win32", {}, "unused"), StorageError);
});

test("an online copy includes a committed pending lesson from the WAL and restores as a pair", async (t) => {
  const f = fixture(t);
  const { dir, path } = desktopStorage({}, f.web, f.userData);
  const source = seed(dir, path);
  try {
    assert(lstatSync(path + "-wal").size > 0);
    source.exec("BEGIN; DELETE FROM pending_lessons");
    writeFileSync(join(dir, "notes.pdf"), "excluded");
    writeFileSync(join(dir, ".env"), "excluded");
    const folder = await backupStudy(f, ({ course, path: selected }) => {
      assert.equal(course, join(dir, "dev.json"));
      assert.equal(selected, path);
      return true;
    });
    source.exec("ROLLBACK");
    assert.deepEqual(readdirSync(folder).sort(), ["dev.json", "synapse.db"]);
    assert.equal(readFileSync(join(folder, "dev.json"), "utf8"), record);
    if (process.platform !== "win32")
      assert.equal(lstatSync(folder).mode & (constants.S_IRWXG | constants.S_IRWXO), 0);
    const restore = desktopStorage({ SYNAPSE_DATA_DIR: folder }, f.web, f.userData);
    const copy = new DatabaseSync(restore.path, { readOnly: true });
    try {
      assert.equal(copy.prepare("PRAGMA quick_check").get().quick_check, "ok");
      assert.equal(copy.prepare("SELECT activity FROM pending_lessons").get().activity, "pending");
    } finally {
      copy.close();
    }
    source.exec("DELETE FROM pending_lessons");
    const next = await backupStudy(f, yes);
    assert.notEqual(next, folder);
    const first = new DatabaseSync(restore.path, { readOnly: true });
    try {
      assert.equal(first.prepare("SELECT id FROM pending_lessons").get().id, "lesson");
    } finally {
      first.close();
    }
  } finally {
    source.close();
  }
});

test("custom course and separate database paths keep the desktop base and restore together", async (t) => {
  const f = fixture(t);
  const dir = join(f.web, "my course");
  const path = join(f.web, "custom.db");
  mkdirSync(dir);
  seed(dir, path).close();
  writeFileSync(f.env, "SYNAPSE_DATA_DIR=my course\nSYNAPSE_DB_PATH=custom.db\n");
  const out = await backupStudy(f, ({ course, path: selected }) => {
    assert.equal(selected, path);
    assert.equal(course, join(dir, "dev.json"));
    return true;
  });
  assert.deepEqual(readdirSync(out).sort(), ["dev.json", "synapse.db"]);
  assert.equal(existsSync(f.userData), false);
  assert.equal(readFileSync(join(dir, "dev.json"), "utf8"), record);
});

test("missing records never create a new source folder or backup", async (t) => {
  const f = fixture(t);
  await assert.rejects(backupStudy(f, yes));
  assert.equal(existsSync(f.userData), false);
  writeFileSync(f.env, "SYNAPSE_DATA_DIR=missing");
  await assert.rejects(backupStudy(f, yes));
  assert.deepEqual(readdirSync(f.web), []);
  assert.deepEqual(readdirSync(f.home), []);
});

test("legacy selection, cancellation, changed courses and ambiguous records", async (t) => {
  const f = fixture(t);
  const saved = desktopStorage({}, f.web, f.userData);
  const dir = join(f.web, ".data");
  mkdirSync(dir);
  seed(dir, join(dir, "synapse.db")).close();
  const output = await backupStudy(f, ({ course }) => {
    assert.equal(course, join(dir, "dev.json"));
    return false;
  });
  assert.equal(output, undefined);
  await assert.rejects(
    backupStudy(f, ({ course }) => {
      writeFileSync(course, record + "\n");
      return true;
    }),
    /course changed/,
  );
  writeFileSync(join(saved.dir, "dev.json"), record);
  await assert.rejects(backupStudy(f, yes), /Both .* contain records/);
  assert.deepEqual(readdirSync(f.home), []);
});

test("linked files and corrupt databases produce no backup", async (t) => {
  const f = fixture(t);
  const { dir, path } = desktopStorage({}, f.web, f.userData);
  const course = join(dir, "dev.json");
  writeFileSync(course, record);
  writeFileSync(path, "corrupt");
  linkSync(course, join(dir, "alias"));
  await assert.rejects(backupStudy(f, yes), StorageError);
  rmSync(join(dir, "alias"));
  await assert.rejects(backupStudy(f, yes));
  assert.equal(readFileSync(path, "utf8"), "corrupt");
  assert.deepEqual(readdirSync(f.home), []);
});

test("incomplete course data, missing tables, learner or migration history cannot pass", async (t) => {
  const f = fixture(t);
  const { dir, path } = desktopStorage({}, f.web, f.userData);
  const source = seed(dir, path);
  try {
    const course = join(dir, "dev.json");
    writeFileSync(course, JSON.stringify({ learner: { studentId: "dev" }, map: { items: [] } }));
    await assert.rejects(backupStudy(f, yes), StorageError);
    writeFileSync(course, record);
    source.exec("DROP TABLE pending_lessons");
    await assert.rejects(backupStudy(f, yes), StorageError);
    source.exec("DELETE FROM schema_migrations WHERE name='0015_pending_lessons.sql'");
    const before = await backupStudy(f, yes);
    source.exec("DELETE FROM learners");
    await assert.rejects(backupStudy(f, yes), StorageError);
    source.exec(
      "INSERT INTO learners VALUES ('test', 'created', 'updated'); DELETE FROM schema_migrations",
    );
    await assert.rejects(backupStudy(f, yes), StorageError);
    assert.deepEqual(
      readdirSync(f.home).map((name) => join(f.home, name)),
      [before],
    );
  } finally {
    source.close();
  }
});

test("the offline CLI confirms paths and reports success only for a complete copy", (t) => {
  const f = fixture(t);
  const scripts = join(f.root, "scripts", "desktop");
  const sql = join(f.root, "packages", "core", "migrations");
  mkdirSync(scripts, { recursive: true });
  mkdirSync(sql, { recursive: true });
  for (const name of ["backup.mjs", "storage.mjs", "package.json"])
    copyFileSync(join(import.meta.dirname, "..", name), join(scripts, name));
  for (const name of files) copyFileSync(join(migrations, name), join(sql, name));
  const dir = join(f.web, ".data");
  mkdirSync(dir);
  seed(dir, join(dir, "synapse.db")).close();
  writeFileSync(f.env, "SYNAPSE_DATA_DIR=.data\nUNRELATED=private-setting\n");
  const run = (input) =>
    spawnSync(process.execPath, [join(scripts, "backup.mjs")], {
      input,
      encoding: "utf8",
      cwd: f.root,
      env: { HOME: f.home, USERPROFILE: f.home, APPDATA: f.home, XDG_CONFIG_HOME: f.home },
    });
  const cancel = run("n\n");
  assert.equal(cancel.status, 0);
  assert.match(cancel.stdout, /Cancelled/);
  assert.deepEqual(readdirSync(f.home), []);
  const saved = run("y\n");
  assert.equal(saved.status, 0);
  assert.match(saved.stdout, /Backup saved/);
  assert(saved.stdout.includes(join(dir, "dev.json")));
  assert(saved.stdout.includes(join(dir, "synapse.db")));
  assert.doesNotMatch(saved.stdout + saved.stderr, /private-setting|Test course/);
  assert.equal(readdirSync(f.home).length, 1);
  writeFileSync(join(dir, "dev.json"), "invalid-private-data");
  const failed = run("y\n");
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Backup failed/);
  assert.doesNotMatch(
    failed.stdout + failed.stderr,
    /private-setting|invalid-private-data|Backup saved/,
  );
});
