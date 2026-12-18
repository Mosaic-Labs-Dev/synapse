import { fork } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import { MIGRATIONS_DIR, migrate, openDatabase, Tunables, TutorLog } from "../src/index.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "vanilla-contention-"));
  return {
    dir,
    path: join(dir, "test.db"),
    close: () => rmSync(dir, { recursive: true, force: true }),
  };
}

async function race(path: string, learnerId?: string) {
  const writers = ["a", "b"].map((label) =>
    fork(
      new URL("./fixtures/sqlite-writer.ts", import.meta.url),
      learnerId ? [path, learnerId, label] : [path],
      {
        execArgv: ["--import", "tsx"],
        silent: true,
      },
    ),
  );
  let ready = 0;
  try {
    await Promise.all(
      writers.map(
        (writer) =>
          new Promise<void>((resolve, reject) => {
            let stderr = "";
            writer.stderr!.on("data", (chunk) => (stderr += chunk));
            writer.on("error", reject);
            writer.on("message", () => {
              if (++ready === writers.length) {
                ready = 0;
                for (const peer of writers) peer.send("go");
              }
            });
            writer.on("close", (code) => (code === 0 ? resolve() : reject(new Error(stderr))));
          }),
      ),
    );
  } finally {
    for (const writer of writers) if (writer.exitCode === null) writer.kill();
  }
}

describe("two processes sharing one database", () => {
  it("creates a fresh WAL store together", async () => {
    const file = fixture();
    try {
      await race(file.path);
      const db = new DatabaseSync(file.path);
      try {
        expect(db.prepare("PRAGMA journal_mode").get()).toMatchObject({ journal_mode: "wal" });
        expect(db.prepare("SELECT version FROM schema_migrations ORDER BY version").all()).toEqual(
          expect.arrayContaining([{ version: 1 }, { version: 2 }]),
        );
      } finally {
        db.close();
      }
    } finally {
      file.close();
    }
  });

  it("upgrades populated 0001 once and keeps both writers' notes", async () => {
    const file = fixture();
    try {
      const first = "0001_learners_questions_answers_notes.sql";
      copyFileSync(join(MIGRATIONS_DIR, first), join(file.dir, first));
      const legacy = openDatabase(file.path, file.dir);
      const log = new TutorLog(legacy);
      const learner = log.localLearner();
      log.addAnswer(learner, "Question", "Original");
      legacy.close();

      await race(file.path, learner);
      const db = new DatabaseSync(file.path);
      try {
        const upgraded = new TutorLog(db);
        expect(upgraded.answers(learner)).toEqual([
          expect.objectContaining({ answer: "Original" }),
        ]);
        expect(db.prepare("SELECT version FROM schema_migrations WHERE version=2").all()).toEqual([
          { version: 2 },
        ]);
        const notes = upgraded.notes(learner).map((row) => row.note);
        expect(notes).toHaveLength(400);
        expect(new Set(notes)).toEqual(
          new Set(["a", "b"].flatMap((label) => Array.from({ length: 200 }, (_, i) => label + i))),
        );
        expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      } finally {
        db.close();
      }
    } finally {
      file.close();
    }
  });

  it("skips a file committed between the first read and the write lock", () => {
    const file = fixture();
    const db = openDatabase(file.path, file.dir);
    const peer = openDatabase(file.path, file.dir);
    try {
      writeFileSync(join(file.dir, "0001_first.sql"), "CREATE TABLE only_once(x);");
      const exec = db.exec.bind(db);
      const competing = vi.spyOn(db, "exec").mockImplementation((sql) => {
        if (sql.startsWith("BEGIN")) {
          // Reproduce the stale read even when the OS schedules the two processes serially.
          expect(migrate(peer, file.dir)).toEqual([1]);
        }
        exec(sql);
      });
      expect(migrate(db, file.dir)).toEqual([]);
      expect(competing).toHaveBeenCalledWith("BEGIN IMMEDIATE");
      expect(db.isTransaction).toBe(false);
      expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([{ version: 1 }]);
    } finally {
      peer.close();
      db.close();
      file.close();
    }
  });

  it("does not mistake versions a peer commits during the order check for a gap", () => {
    const file = fixture();
    const db = openDatabase(file.path, file.dir);
    const peer = openDatabase(file.path, file.dir);
    try {
      writeFileSync(join(file.dir, "0001_first.sql"), "CREATE TABLE first_only(x);");
      writeFileSync(join(file.dir, "0002_second.sql"), "CREATE TABLE second_only(x);");
      const prepare = db.prepare.bind(db);
      let raced = false;
      vi.spyOn(db, "prepare").mockImplementation((sql) => {
        const statement = prepare(sql);
        if (!sql.startsWith("SELECT version FROM schema_migrations WHERE")) return statement;
        const get = statement.get.bind(statement);
        // The peer applies every file right after this opener sees 0001 as pending.
        return Object.assign(statement, {
          get: (...args: Parameters<typeof get>) => {
            const row = get(...args);
            if (!raced && row === undefined) {
              raced = true;
              expect(migrate(peer, file.dir)).toEqual([1, 2]);
            }
            return row;
          },
        });
      });
      expect(migrate(db, file.dir)).toEqual([]);
      expect(raced).toBe(true);
    } finally {
      peer.close();
      db.close();
      file.close();
    }
  });

  it("retries a busy WAL switch before applying migrations", () => {
    const file = fixture();
    const holder = new DatabaseSync(file.path);
    const prepare = DatabaseSync.prototype.prepare;
    let attempts = 0;
    // Let SQLite report a real lock on the first switch. Release it only
    // when the opener retries, independently of process scheduling.
    const spy = vi.spyOn(DatabaseSync.prototype, "prepare").mockImplementation(function (
      this: DatabaseSync,
      sql,
    ) {
      if (sql === "PRAGMA journal_mode = WAL" && ++attempts === 2) holder.exec("ROLLBACK");
      return prepare.call(this, sql);
    });
    try {
      holder.exec("BEGIN IMMEDIATE");
      const db = openDatabase(file.path);
      try {
        expect(attempts).toBe(2);
        expect(db.prepare("PRAGMA journal_mode").get()).toMatchObject({ journal_mode: "wal" });
        expect(db.prepare("SELECT version FROM schema_migrations WHERE version = 1").get()).toEqual(
          {
            version: 1,
          },
        );
      } finally {
        db.close();
      }
    } finally {
      spy.mockRestore();
      holder.close();
      file.close();
    }
  });

  it("fails on a persistent WAL lock and can reopen after release", () => {
    const file = fixture();
    const holder = new DatabaseSync(file.path);
    // Exercise the timeout path with a short test budget, without a wall-clock assertion.
    const timeout = vi.spyOn(Tunables.prototype, "number").mockReturnValue(2);
    try {
      holder.exec("BEGIN IMMEDIATE");
      expect(() => openDatabase(file.path)).toThrow(/database is locked/);
      holder.exec("ROLLBACK");
      const db = openDatabase(file.path);
      try {
        expect(timeout).toHaveBeenCalledWith("C70");
        expect(db.prepare("PRAGMA busy_timeout").get()).toMatchObject({ timeout: 2 });
        expect(db.prepare("PRAGMA foreign_keys").get()).toMatchObject({ foreign_keys: 1 });
        holder.exec("BEGIN IMMEDIATE");
        expect(() => db.exec("BEGIN IMMEDIATE")).toThrow(/database is locked/);
        expect(db.isTransaction).toBe(false);
        holder.exec("ROLLBACK");
      } finally {
        db.close();
      }
    } finally {
      timeout.mockRestore();
      holder.close();
      file.close();
    }
  });

  it("surfaces a non-lock migration error and keeps the failed file out of the ledger", () => {
    const file = fixture();
    try {
      writeFileSync(
        join(file.dir, "0001_invalid.sql"),
        "CREATE TABLE partial(x); INSERT INTO missing VALUES (1);",
      );
      expect(() => openDatabase(file.path, file.dir)).toThrow(
        /0001_invalid.*no such table: missing/,
      );
      const db = new DatabaseSync(file.path);
      try {
        expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([]);
        expect(db.prepare("SELECT name FROM sqlite_schema WHERE name='partial'").all()).toEqual([]);
        db.exec("BEGIN IMMEDIATE; ROLLBACK");
      } finally {
        db.close();
      }
    } finally {
      file.close();
    }
  });
});
