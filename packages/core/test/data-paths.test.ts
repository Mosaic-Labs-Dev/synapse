import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import {
  appDatabasePath,
  localDatabasePath,
  localDataDirectory,
  moveDatabase,
  openDatabase,
  TutorLog,
} from "../src/index.js";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "vanilla-paths-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

afterEach(() => vi.unstubAllEnvs());

it("uses local Windows data, macOS Application Support and the Linux XDG data directory", () => {
  expect(appDatabasePath("win32", { LOCALAPPDATA: "D:\\Profile" })).toBe(
    "D:\\Profile\\Vanilla\\vanilla.db",
  );
  expect(() => appDatabasePath("win32", {})).toThrow(/LOCALAPPDATA/);
  expect(appDatabasePath("darwin", {}, "/Users/test")).toBe(
    "/Users/test/Library/Application Support/Vanilla/vanilla.db",
  );
  expect(appDatabasePath("linux", { XDG_DATA_HOME: "/vol/data" })).toBe(
    "/vol/data/vanilla/vanilla.db",
  );
  expect(appDatabasePath("linux", { XDG_DATA_HOME: "relative" }, "/home/test")).toBe(
    "/home/test/.local/share/vanilla/vanilla.db",
  );
});

it("uses the same default for an installed client passing .data and an unconfigured app", () => {
  const root = fixture();
  vi.stubEnv("VANILLA_DATA_DIR", undefined);
  const dir = localDataDirectory();
  vi.stubEnv("VANILLA_DATA_DIR", dir);
  expect(localDataDirectory()).toBe(dir);
  vi.stubEnv("VANILLA_DB_PATH", undefined);
  vi.stubEnv("XDG_DATA_HOME", root);
  vi.stubEnv("LOCALAPPDATA", root);
  vi.stubEnv("HOME", root);
  const previous = join(root, ".data");
  const path = localDatabasePath(previous, root);
  expect(path).toBe(appDatabasePath());
  expect(existsSync(dirname(path))).toBe(true);
  expect(existsSync(path)).toBe(false);
  mkdirSync(previous);
  writeFileSync(join(previous, "vanilla.db"), "");
  expect(localDatabasePath(previous, root)).toBe(join(previous, "vanilla.db"));
});

it("keeps custom data folders isolated and gives an explicit database path precedence", () => {
  const root = fixture();
  const dir = join(root, "custom");
  vi.stubEnv("VANILLA_DB_PATH", undefined);
  expect(localDatabasePath(dir, root)).toBe(join(dir, "vanilla.db"));
  vi.stubEnv("VANILLA_DB_PATH", "records.db");
  expect(localDatabasePath(dir, root)).toBe(join(root, "records.db"));
  vi.stubEnv("VANILLA_DB_PATH", ":memory:");
  expect(localDatabasePath(dir, root)).toBe(":memory:");
});

it("closes the store and moves committed WAL writes into the new file", () => {
  const root = fixture();
  const source = join(root, "vanilla.db");
  const target = join(root, "new", "moved.db");
  const db = openDatabase(source);
  const log = new TutorLog(db);
  const learner = log.localLearner();
  log.addAnswer(learner, "Question", "Answer");
  expect(statSync(source + "-wal").size).toBeGreaterThan(0);
  moveDatabase(db, target);
  expect(db.isOpen).toBe(false);
  for (const suffix of ["", "-wal", "-shm"]) expect(existsSync(source + suffix)).toBe(false);
  const moved = openDatabase(target);
  try {
    expect(new TutorLog(moved).answers(learner)).toEqual([
      expect.objectContaining({ answer: "Answer" }),
    ]);
  } finally {
    moved.close();
  }
});

it("leaves the original in place while another connection is using the WAL", () => {
  const root = fixture();
  const source = join(root, "vanilla.db");
  const other = openDatabase(source);
  const target = join(root, "moved.db");
  try {
    expect(() => moveDatabase(openDatabase(source), target)).toThrow(/side files/);
    expect(existsSync(source)).toBe(true);
    expect(existsSync(target)).toBe(false);
  } finally {
    other.close();
  }
});

it.each(["", "-wal", "-shm", "-journal"])(
  "refuses a destination with an existing file %s",
  (suffix) => {
    const root = fixture();
    const target = join(root, "moved.db");
    const db = openDatabase(join(root, "vanilla.db"));
    try {
      writeFileSync(target + suffix, "untouched");
      expect(() => moveDatabase(db, target)).toThrow();
      expect(readFileSync(target + suffix, "utf8")).toBe("untouched");
      expect(db.isOpen).toBe(true);
    } finally {
      db.close();
    }
  },
);
