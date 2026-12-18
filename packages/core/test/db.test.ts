import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { migrate, MigrationOrderError, openDatabase, TutorLog, uuidv7 } from "../src/index.js";
import { DatabaseSync } from "node:sqlite";

describe("uuidv7", () => {
  it("is a version 7 UUID that sorts by time", () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
});

describe("migrations", () => {
  const cache = "0008_content_cache.sql";
  const checkpoints = "0008_extraction_checkpoints.sql";

  it.each([false, true])(
    "refuses duplicates before creating a file or switching to WAL (existing database %s)",
    (existing) => {
      const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
      try {
        const path = join(dir, "store.db");
        if (existing) {
          const db = new DatabaseSync(path);
          try {
            db.exec("PRAGMA journal_mode = DELETE; CREATE TABLE saved (id TEXT) STRICT;");
          } finally {
            db.close();
          }
        }
        writeFileSync(join(dir, cache), "SELECT 1;");
        writeFileSync(join(dir, checkpoints), "SELECT 2;");
        const entries = readdirSync(dir).sort();
        const before = existing ? readFileSync(path) : undefined;
        expect(() => openDatabase(path, dir)).toThrow(/Duplicate migration version 8/);
        expect(readdirSync(dir).sort()).toEqual(entries);
        if (before) expect(readFileSync(path).equals(before)).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  for (const enableForeignKeyConstraints of [true, false]) {
    it.each(["fresh", cache, checkpoints])(
      `rejects duplicate versions before any write on %s (foreign keys ${enableForeignKeyConstraints})`,
      (history) => {
        const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
        const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints });
        try {
          const files = new Map([
            [
              cache,
              "CREATE TABLE cache (id TEXT PRIMARY KEY) STRICT; INSERT INTO cache VALUES ('a');",
            ],
            [
              checkpoints,
              "CREATE TABLE checkpoints (id TEXT PRIMARY KEY) STRICT; INSERT INTO checkpoints VALUES ('b');",
            ],
          ]);
          if (history !== "fresh") {
            writeFileSync(join(dir, history), files.get(history)!);
            expect(migrate(db, dir)).toEqual([8]);
          }
          for (const [file, sql] of files) {
            if (file !== history) writeFileSync(join(dir, file), sql);
          }
          writeFileSync(join(dir, "0001_earlier.sql"), "CREATE TABLE earlier (id TEXT) STRICT;");

          const snapshot = () => ({
            schema: db.prepare("SELECT name, sql FROM sqlite_schema ORDER BY name").all(),
            ledger: history === "fresh" ? [] : db.prepare("SELECT * FROM schema_migrations").all(),
            data:
              history === "fresh"
                ? []
                : db
                    .prepare(
                      history === cache ? "SELECT * FROM cache" : "SELECT * FROM checkpoints",
                    )
                    .all(),
            changes: db.prepare("SELECT total_changes() AS n").get(),
            foreignKeys: db.prepare("PRAGMA foreign_keys").get(),
          });
          const before = snapshot();
          for (let attempt = 0; attempt < 2; attempt++) {
            expect(() => migrate(db, dir)).toThrow(
              `Duplicate migration version 8: ${cache} and ${checkpoints}`,
            );
            expect(snapshot()).toEqual(before);
            expect(db.isTransaction).toBe(false);
          }
          db.exec("BEGIN");
          expect(() => migrate(db, dir)).toThrow(/inside a transaction/);
          expect(db.isTransaction).toBe(true);
          db.exec("ROLLBACK");
        } finally {
          db.close();
          rmSync(dir, { recursive: true, force: true });
        }
      },
    );
  }

  for (const enableForeignKeyConstraints of [true, false]) {
    it(`refuses a new 0003 after 0007 before any pending SQL runs (foreign keys ${enableForeignKeyConstraints})`, () => {
      const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
      const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints });
      try {
        writeFileSync(
          join(dir, "0001_first.sql"),
          "CREATE TABLE tally (n INTEGER) STRICT; INSERT INTO tally VALUES (1);",
        );
        writeFileSync(join(dir, "0007_double.sql"), "UPDATE tally SET n = n * 2;");
        expect(migrate(db, dir)).toEqual([1, 7]);

        writeFileSync(join(dir, "0003_late.sql"), "UPDATE tally SET n = n + 1;");
        writeFileSync(join(dir, "0008_next.sql"), "UPDATE tally SET n = n + 100;");
        const snapshot = () => ({
          schema: db.prepare("SELECT name, sql FROM sqlite_schema ORDER BY name").all(),
          ledger: db.prepare("SELECT * FROM schema_migrations ORDER BY version").all(),
          data: db.prepare("SELECT n FROM tally").all(),
          // total_changes also counts writes that a rollback would hide.
          changes: db.prepare("SELECT total_changes() AS n").get(),
          foreignKeys: db.prepare("PRAGMA foreign_keys").get(),
        });
        const before = snapshot();
        for (let attempt = 0; attempt < 2; attempt++) {
          let thrown: unknown;
          try {
            migrate(db, dir);
          } catch (error) {
            thrown = error;
          }
          expect(thrown).toBeInstanceOf(MigrationOrderError);
          expect(thrown).toMatchObject({ file: "0003_late.sql", version: 3, highestRecorded: 7 });
          expect((thrown as Error).message).toMatch(
            /0003_late\.sql \(version 3\) is below version 7.*previous Vanilla version.*renumbered above 7/,
          );
          expect(snapshot()).toEqual(before);
          expect(db.isTransaction).toBe(false);
        }
        expect(before.data).toEqual([{ n: 2 }]);
        expect(before.foreignKeys).toEqual({ foreign_keys: Number(enableForeignKeyConstraints) });
      } finally {
        db.close();
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }

  it("refuses a lower file on startup and leaves the store file unchanged", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
    const migrations = join(dir, "migrations");
    const path = join(dir, "store.db");
    try {
      mkdirSync(migrations);
      writeFileSync(join(migrations, "0002_saved.sql"), "CREATE TABLE saved (id TEXT) STRICT;");
      writeFileSync(join(migrations, "0070_more.sql"), "INSERT INTO saved VALUES ('a');");
      openDatabase(path, migrations).close();
      const before = readFileSync(path);

      writeFileSync(join(migrations, "0030_late.sql"), "DROP TABLE saved;");
      expect(() => openDatabase(path, migrations)).toThrow(MigrationOrderError);
      expect(readFileSync(path).equals(before)).toBe(true);

      // Recovery: the same file renumbered above the highest recorded version runs.
      rmSync(join(migrations, "0030_late.sql"));
      writeFileSync(join(migrations, "0071_late.sql"), "INSERT INTO saved VALUES ('b');");
      const db = openDatabase(path, migrations);
      try {
        expect(db.prepare("SELECT id FROM saved ORDER BY id").all()).toEqual([
          { id: "a" },
          { id: "b" },
        ]);
        expect(db.prepare("SELECT version FROM schema_migrations ORDER BY version").all()).toEqual([
          { version: 2 },
          { version: 70 },
          { version: 71 },
        ]);
      } finally {
        db.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps starting a sparse history whose gaps have no pending file", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
    const db = new DatabaseSync(":memory:");
    try {
      // Late lower files recorded by an older runner stay as they are.
      writeFileSync(join(dir, "0001_a.sql"), "CREATE TABLE t (n INTEGER) STRICT;");
      writeFileSync(join(dir, "0070_b.sql"), "INSERT INTO t VALUES (70);");
      expect(migrate(db, dir)).toEqual([1, 70]);
      db.prepare(
        "INSERT INTO schema_migrations VALUES (40, '0040_c.sql', '2026-01-01T00:00:00Z')",
      ).run();
      writeFileSync(join(dir, "0040_c.sql"), "INSERT INTO t VALUES (40);");
      const ledger = db.prepare("SELECT * FROM schema_migrations ORDER BY version").all();
      expect(migrate(db, dir)).toEqual([]);
      writeFileSync(join(dir, "0071_d.sql"), "INSERT INTO t VALUES (71);");
      expect(migrate(db, dir)).toEqual([71]);
      expect(
        db.prepare("SELECT * FROM schema_migrations ORDER BY version").all().slice(0, 3),
      ).toEqual(ledger);
      expect(db.prepare("SELECT n FROM t ORDER BY n").all()).toEqual([{ n: 70 }, { n: 71 }]);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("orders unique sparse versions and ignores files outside the migration pattern", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
    const db = new DatabaseSync(":memory:");
    try {
      writeFileSync(join(dir, "0010_insert.sql"), "INSERT INTO cache VALUES ('a');");
      writeFileSync(join(dir, cache), "CREATE TABLE cache (id TEXT PRIMARY KEY) STRICT;");
      for (const name of ["008_short.sql", "00008_long.sql", "0008_.sql", "0008_copy.sql.bak"]) {
        writeFileSync(join(dir, name), "invalid SQL");
      }
      expect(migrate(db, dir)).toEqual([8, 10]);
      expect(migrate(db, dir)).toEqual([]);
      expect(db.prepare("SELECT * FROM cache").all()).toEqual([{ id: "a" }]);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("closes a failed startup and reopens the same file with only the pending migration", () => {
    const dir = mkdtempSync(join(tmpdir(), "failed-migration-"));
    const path = join(dir, "store.db");
    const pending = join(dir, "0002_next.sql");
    const close = vi.spyOn(DatabaseSync.prototype, "close");
    try {
      writeFileSync(
        join(dir, "0001_saved.sql"),
        "CREATE TABLE saved (id TEXT PRIMARY KEY) STRICT; INSERT INTO saved VALUES ('a');",
      );
      writeFileSync(pending, "INSERT INTO saved VALUES ('b'), ('a');");
      expect(() => openDatabase(path, dir)).toThrow(/0002_next.*UNIQUE/);
      // SQLite can allow a second handle even when the first one leaked.
      expect(close).toHaveBeenCalledOnce();
      expect(close.mock.contexts[0]).toHaveProperty("isOpen", false);

      writeFileSync(pending, "INSERT INTO saved VALUES ('b');");
      const db = openDatabase(path, dir);
      try {
        expect(db.prepare("SELECT id FROM saved ORDER BY id").all()).toEqual([
          { id: "a" },
          { id: "b" },
        ]);
        expect(db.prepare("SELECT version FROM schema_migrations ORDER BY version").all()).toEqual([
          { version: 1 },
          { version: 2 },
        ]);
        expect(migrate(db, dir)).toEqual([]);
        expect(db.isOpen).toBe(true);
      } finally {
        db.close();
      }
    } finally {
      close.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preserves the original setup error even if closing also fails", () => {
    const failure = new Error("pragma failed");
    const exec = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementationOnce(() => {
      throw failure;
    });
    const realClose = DatabaseSync.prototype.close;
    const close = vi.spyOn(DatabaseSync.prototype, "close").mockImplementationOnce(function (
      this: DatabaseSync,
    ) {
      realClose.call(this);
      throw new Error("close failed");
    });
    try {
      let caught: unknown;
      try {
        openDatabase(":memory:");
      } catch (error) {
        caught = error;
      }
      expect(caught).toBe(failure);
      expect(close).toHaveBeenCalledOnce();
      expect(close.mock.contexts[0]).toHaveProperty("isOpen", false);
    } finally {
      exec.mockRestore();
      close.mockRestore();
    }
  });

  it("applies numbered files once, in order", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
    try {
      writeFileSync(join(dir, "0002_second.sql"), "CREATE TABLE b (id TEXT PRIMARY KEY) STRICT;");
      writeFileSync(join(dir, "0001_first.sql"), "CREATE TABLE a (id TEXT PRIMARY KEY) STRICT;");
      const db = new DatabaseSync(":memory:");
      expect(migrate(db, dir)).toEqual([1, 2]);
      expect(migrate(db, dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens a private temporary store for an empty path", () => {
    const db = openDatabase("");
    try {
      expect(db.prepare("PRAGMA database_list").get()).toMatchObject({ name: "main", file: "" });
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
      const log = new TutorLog(db);
      const learner = log.localLearner();
      log.addNote(learner, "Temporary");
      expect(log.notes(learner)).toHaveLength(1);
    } finally {
      db.close();
    }
    const next = openDatabase("");
    try {
      expect(next.prepare("SELECT * FROM notes").all()).toEqual([]);
    } finally {
      next.close();
    }
  });

  it("checks each file even if the caller started with foreign keys off", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
    const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false });
    try {
      writeFileSync(
        join(dir, "0001_parent.sql"),
        "CREATE TABLE parent (id TEXT PRIMARY KEY) STRICT;",
      );
      writeFileSync(
        join(dir, "0002_orphan.sql"),
        "CREATE TABLE child (p TEXT REFERENCES parent(id)) STRICT; INSERT INTO child VALUES ('a');",
      );
      writeFileSync(join(dir, "0003_later.sql"), "INSERT INTO parent VALUES ('a');");

      expect(() => migrate(db, dir)).toThrow(/0002_orphan.*FOREIGN KEY/);
      expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([{ version: 1 }]);
      expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'child'").all()).toEqual([]);
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 0 });
      expect(db.isTransaction).toBe(false);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects an existing transaction before touching the ledger or caller's work", () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec("BEGIN; CREATE TABLE pending (id TEXT PRIMARY KEY) STRICT;");
      expect(() => migrate(db)).toThrow(/transaction/);
      expect(db.isTransaction).toBe(true);
      expect(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all()).toEqual([
        { name: "pending" },
      ]);
      db.exec("ROLLBACK");
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    } finally {
      db.close();
    }
  });

  it("restores enforcement and reports the failed file when SQLite rolls it back", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanilla-migrations-"));
    const db = new DatabaseSync(":memory:");
    try {
      writeFileSync(
        join(dir, "0001_duplicate.sql"),
        `CREATE TABLE parent (id TEXT PRIMARY KEY) STRICT;
         INSERT OR ROLLBACK INTO parent VALUES ('a'), ('a');`,
      );
      expect(() => migrate(db, dir)).toThrow(/0001_duplicate.*UNIQUE/);
      expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([]);
      expect(db.isTransaction).toBe(false);
      expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens the real store with its tables", () => {
    const db = openDatabase(":memory:");
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
        name: string;
      }[]
    ).map((t) => t.name);
    expect(tables).toEqual(
      expect.arrayContaining(["answers", "learners", "notes", "questions", "schema_migrations"]),
    );
  });
});

describe("TutorLog", () => {
  it("keeps one local learner, with UTC times on every row", () => {
    const log = new TutorLog(openDatabase(":memory:"));
    const learner = log.localLearner();
    expect(log.localLearner()).toBe(learner);
    log.addQuestion(learner, "Q1");
    log.addAnswer(learner, "Q1", "A1");
    log.addNote(learner, "N1");
    expect(log.answers(learner)[0]).toMatchObject({ question: "Q1", answer: "A1" });
    expect(log.answers(learner)[0]!.at).toMatch(/Z$/);
    expect(log.notes(learner)[0]!.at).toMatch(/Z$/);
  });

  it("doesn't save the same answer to the same question twice in a row", () => {
    const log = new TutorLog(openDatabase(":memory:"));
    const learner = log.localLearner();
    expect(log.addAnswer(learner, "Q1", "A1")).toBe(true);
    expect(log.addAnswer(learner, "Q1", "A1")).toBe(false);
    expect(log.addAnswer(learner, "Q1", "A2")).toBe(true);
  });

  it("deletes everything about a learner", () => {
    const log = new TutorLog(openDatabase(":memory:"));
    const learner = log.localLearner();
    log.addAnswer(learner, "Q1", "A1");
    log.addNote(learner, "N1");
    log.deleteLearner(learner);
    expect(log.answers(learner)).toEqual([]);
    expect(log.notes(learner)).toEqual([]);
  });
});
