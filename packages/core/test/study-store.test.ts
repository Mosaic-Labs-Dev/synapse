import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AttemptStore,
  emptyMap,
  emptyStudentData,
  loadOrCreate,
  loadTunables,
  openDatabase,
  openStudyStore,
  TutorLog,
  utcNow,
  uuidv7,
} from "../src/index.js";

describe("shared study store", () => {
  let dataDir: string;
  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), "synapse-study-"));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("creates the database parent on first use with a custom file path", () => {
    const dir = join(dataDir, "fresh");
    const dbPath = join(dir, "test.db");
    const store = openStudyStore({ dataDir: dir, dbPath, localStudentId: "local" });
    const id = store.tutorLog.localLearner();
    store.close();
    const db = openDatabase(dbPath);
    expect(db.prepare("SELECT id FROM learners").all()).toEqual([{ id }]);
    db.close();
  });

  it("stops before serving an ambiguous database and explains recovery without exposing IDs", () => {
    const dbPath = join(dataDir, "ambiguous.db");
    const db = openDatabase(dbPath);
    const add = db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)");
    const now = utcNow();
    const ids = [uuidv7(), uuidv7()];
    for (const id of ids) add.run(id, now, now);
    const original = db.prepare("SELECT * FROM learners ORDER BY id").all();
    db.close();

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const localStudentId of ["dev", "local"]) {
      expect(() => openStudyStore({ dataDir, dbPath, localStudentId })).toThrow(/ambiguous/i);
      expect(log).toHaveBeenLastCalledWith(
        expect.stringMatching(/multiple learners.*SYNAPSE_DB_PATH.*restart/),
      );
    }
    for (const id of ids) expect(JSON.stringify(log.mock.calls)).not.toContain(id);

    const check = openDatabase(dbPath);
    expect(check.prepare("SELECT * FROM learners ORDER BY id").all()).toEqual(original);
    check.close();
  });

  it("reopens one installation across adapters with every submission and model field, without JSON", async () => {
    const web = openStudyStore({ dataDir, localStudentId: "dev" });
    const id = web.tutorLog.localLearner();
    const questionId = web.tutorLog.addQuestion(id, "Give the length.");
    const sessionId = web.attempts.startSession(id);
    const input = { questionId, sessionId, response: "3 m" };
    for (const itemId of ["unit", "quantity"]) {
      web.attempts.addRubricPart(id, questionId, { itemId, marks: 1, criteria: itemId });
    }
    const parts = [
      { itemId: "unit", score: 1, markingConfidence: 0.9, feedback: "Correct" },
      { itemId: "quantity", score: 0, markingConfidence: 0, feedback: "Check the scale" },
    ];
    const measured = { responseTimeMs: 1350, marks: 1, markingConfidence: 0.8 };
    const first = web.attempts.addMarkedAttempt(id, { ...input, ...measured }, { parts });
    const second = web.attempts.addAttempt(id, input);
    const zero = { responseTimeMs: 0, marks: 0, markingConfidence: 0 };
    const third = web.attempts.addAttempt(id, { ...input, ...zero });
    expect(() => web.attempts.addMarkedAttempt(id, input, { parts: parts.slice(1) })).toThrow();
    web.attempts.endSession(id, sessionId);

    const now = utcNow();
    const learned = { value: 1, setAt: now };
    const manual = { value: 0.7, setAt: now, note: "Manual setting" };
    const ability = { mean: -0.5, uncertainty: 1.2 };
    const fsrs = { stability: 2, difficulty: 4, lastReview: null, due: now };
    const tunables = await loadTunables();
    const weights = { value: tunables.get("B6"), setAt: now };
    web.learners.setExamDate(id, "2027-01-01");
    web.learners.setAbility(id, "unit", ability);
    web.learners.setFsrs(id, "unit", fsrs);
    web.learners.setOverride(id, "B1", "learned", learned);
    web.learners.setOverride(id, "B1", "manual", manual);
    web.learners.setOverride(id, "B6", "learned", weights);
    const local = await loadOrCreate(web, "dev");
    web.close();

    const mcp = openStudyStore({ dataDir, localStudentId: "local" });
    try {
      const record = (await loadOrCreate(mcp, "local")).learner;
      expect(record).toEqual(local.learner);
      expect(record).toEqual({
        studentId: id,
        examDate: "2027-01-01",
        abilities: { unit: ability },
        fsrs: { unit: fsrs },
        tunableOverrides: { B1: { learned, manual }, B6: { learned: weights } },
      });
      expect(tunables.forStudent(record.tunableOverrides).number("B1")).toBe(manual.value);
      expect(await mcp.load("nobody")).toBeNull();
      expect(mcp.attempts.sessions(id)).toMatchObject([
        { id: sessionId, endedAt: expect.any(String) },
      ]);
      const rows = mcp.attempts.attempts(id);
      expect(rows).toHaveLength(3);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: first, ...input, ...measured }),
          expect.objectContaining({
            id: second,
            ...input,
            responseTimeMs: null,
            marks: null,
            markingConfidence: null,
          }),
          expect.objectContaining({ id: third, ...input, ...zero }),
        ]),
      );
      expect(mcp.attempts.partMarks(id, first)).toMatchObject([...parts].reverse());
      expect(mcp.attempts.partMarks(id, second)).toEqual([]);
      expect(mcp.tutorLog.answers(id)).toHaveLength(3);
    } finally {
      mcp.close();
    }
  });

  it("rejects a stale rubric when another connection commits between read and write", () => {
    const path = join(dataDir, "study.db");
    const db = openDatabase(path);
    const other = openDatabase(path);
    try {
      const store = new AttemptStore(db);
      const log = new TutorLog(db);
      const learner = log.localLearner();
      const questionId = log.addQuestion(learner, "Give the length.");
      const input = { questionId, sessionId: store.startSession(learner), response: "3 m" };
      store.addRubricPart(learner, questionId, { itemId: "value", marks: 1, criteria: "Give 3" });
      const value = { itemId: "value", score: 1, markingConfidence: 1, feedback: "Correct" };

      // Schedule a real WAL commit after the SELECT without relying on thread timing.
      const read = store.rubricParts.bind(store);
      vi.spyOn(store, "rubricParts").mockImplementationOnce((id, question) => {
        const snapshot = read(id, question);
        new AttemptStore(other).addRubricPart(id, question, {
          itemId: "unit",
          marks: 1,
          criteria: "Give metres",
        });
        return snapshot;
      });

      const submit = () => store.addMarkedAttempt(learner, input, { parts: [value] });
      expect(submit).toThrow(/locked|busy/i);
      expect(db.isTransaction).toBe(false);
      expect(store.rubricParts(learner, questionId)).toHaveLength(2);
      expect(submit).toThrow(/one mark per rubric item/);
      expect(store.attempts(learner)).toEqual([]);
      expect(db.prepare("SELECT * FROM answer_part_marks").all()).toEqual([]);

      const unit = { ...value, itemId: "unit" };
      const saved = store.addMarkedAttempt(learner, input, { parts: [value, unit] });
      expect(store.partMarks(learner, saved)).toMatchObject([unit, value]);
    } finally {
      other.close();
      db.close();
    }
  });

  it("rolls back a failed marked submission while preserving the caller's transaction", () => {
    const db = openDatabase(":memory:");
    try {
      const store = new AttemptStore(db);
      const log = new TutorLog(db);
      const learner = log.localLearner();
      const questionId = log.addQuestion(learner, "Give the length.");
      const input = { questionId, sessionId: store.startSession(learner), response: "3 m" };
      const parts = ["value", "unit"].map((itemId) => {
        store.addRubricPart(learner, questionId, { itemId, marks: 1, criteria: itemId });
        return { itemId, score: 1, markingConfidence: 1, feedback: "Correct" };
      });
      db.exec("BEGIN");
      const saved = store.addMarkedAttempt(learner, input, { parts });
      db.exec(`CREATE TEMP TRIGGER reject_second_part BEFORE INSERT ON answer_part_marks
        WHEN NEW.feedback = 'Reject' BEGIN SELECT RAISE(ABORT, 'part failed'); END`);
      const bad = [parts[0]!, { ...parts[1]!, feedback: "Reject" }];
      expect(() => store.addMarkedAttempt(learner, input, { parts: bad })).toThrow(/part failed/);
      expect(db.isTransaction).toBe(true);
      expect(store.attempts(learner)).toMatchObject([{ id: saved }]);
      expect(store.partMarks(learner, saved)).toHaveLength(2);
      db.exec("ROLLBACK");
      expect(store.attempts(learner)).toEqual([]);
      expect(db.prepare("SELECT * FROM answer_part_marks").all()).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("rejects foreign learner links and never resolves marks from the wrong question", () => {
    const dbPath = join(dataDir, "custom.db");
    const store = openStudyStore({ dataDir, dbPath, localStudentId: "dev" });
    const learner = store.tutorLog.localLearner();
    const db = openDatabase(dbPath);
    const other = uuidv7();
    db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
      other,
      utcNow(),
      utcNow(),
    );
    db.close();
    const sessionId = store.attempts.startSession(other);
    const questionId = store.tutorLog.addQuestion(learner, "Give the unit.");
    const foreign = store.tutorLog.addQuestion(other, "Give the unit.");
    const input = { sessionId, questionId, response: "m" };
    const part = { itemId: "unit", marks: 1, criteria: "Give the unit." };
    const rubricPartId = store.attempts.addRubricPart(learner, questionId, part);
    store.attempts.addRubricPart(other, foreign, part);
    const parts = [{ itemId: "unit", score: 1, markingConfidence: 1, feedback: "Correct" }];
    expect(() => store.attempts.addMarkedAttempt(learner, input, { parts })).toThrow(/FOREIGN KEY/);
    expect(() => store.attempts.addMarkedAttempt(other, input, { parts })).toThrow();
    expect(() =>
      store.attempts.addAttempt(other, {
        ...input,
        questionId: foreign,
        partMarks: [{ rubricPartId, score: 1 }],
      }),
    ).toThrow(/FOREIGN KEY/);
    expect(store.attempts.attempts(learner)).toEqual([]);
    expect(store.attempts.attempts(other)).toEqual([]);
    store.close();
  });

  it("describes a new JSON upload without assuming an old learner", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const upload = {
      ...emptyStudentData("dev"),
      map: { ...emptyMap(), items: [{ id: "unit", label: "Unit" }] },
      extraction: { linkLog: [] },
    };
    const path = join(dataDir, "dev.json");
    const original = JSON.stringify(upload);
    writeFileSync(path, original);
    const store = openStudyStore({ dataDir, localStudentId: "dev" });
    try {
      expect((await store.load("dev"))?.map).toEqual(upload.map);
      expect(readFileSync(path, "utf8")).toBe(original);
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/map and queue from JSON.*If it contains prior learner data.*#149/),
      );
    } finally {
      store.close();
    }
  });

  it("warns once per open store when a JSON course first appears", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const options = { dataDir, localStudentId: "dev" };
    const store = openStudyStore(options);
    try {
      await store.load("dev");
      expect(warn).not.toHaveBeenCalled();
      writeFileSync(join(dataDir, "dev.json"), JSON.stringify({ map: emptyMap(), queue: [] }));
      await Promise.all([store.load("dev"), store.load("dev")]);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      store.close();
    }
    const reopened = openStudyStore(options);
    try {
      await reopened.load("dev");
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      reopened.close();
    }
  });

  it("retains the legacy course without validating, importing or modifying its learner", async () => {
    const path = join(dataDir, "dev.json");
    const course = { map: { ...emptyMap(), items: [{ id: "unit", label: "Unit" }] }, queue: [] };
    const original = JSON.stringify({ ...course, learner: { examDate: "stale" } });
    writeFileSync(path, original);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = openStudyStore({ dataDir, localStudentId: "dev" });
    const id = store.tutorLog.localLearner();
    store.learners.setExamDate(id, "2027-02-01");
    expect(await store.load("dev")).toMatchObject({
      ...course,
      learner: { studentId: id, examDate: "2027-02-01" },
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("#149"));
    expect(readFileSync(path, "utf8")).toBe(original);
    await expect(store.load("../other")).rejects.toThrow(/may only use/);
    store.close();
  });
});
