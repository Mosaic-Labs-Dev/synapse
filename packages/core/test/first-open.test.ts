import { describe, expect, it } from "vitest";
import {
  DEFAULT_LESSON_RICHNESS,
  LessonPreferences,
  MemoryStore,
  emptyStudentData,
  saveFirstOpen,
} from "../src/index.js";
import { openDatabase } from "../src/db/database.js";

const L = "learner-1";

describe("first-open answers", () => {
  it("saves a chosen richness and an exam date", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    const saved = await saveFirstOpen(store, db, L, { richness: "full", examDate: "2027-06-01" });
    expect(saved).toEqual({ richness: "full", source: "chosen" });
    const prefs = new LessonPreferences(db);
    expect(prefs.examDate(L)).toBe("2027-06-01");
    expect(prefs.get(L)).toEqual({ richness: "full", source: "chosen" });
  });

  it("skipping falls back to Quick, marked as a fallback, with no exam date", async () => {
    const db = openDatabase(":memory:");
    const saved = await saveFirstOpen(new MemoryStore(), db, L, {});
    expect(saved).toEqual({ richness: DEFAULT_LESSON_RICHNESS, source: "default" });
    expect(new LessonPreferences(db).examDate(L)).toBeUndefined();
  });

  it("an explicit Quick is distinguishable from the fallback", async () => {
    const db = openDatabase(":memory:");
    await saveFirstOpen(new MemoryStore(), db, L, { richness: "quick" });
    expect(new LessonPreferences(db).get(L)?.source).toBe("chosen");
  });

  it("a later skip keeps an earlier choice and exam date", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    await saveFirstOpen(store, db, L, { richness: "visual", examDate: "2027-06-01" });
    const again = await saveFirstOpen(store, db, L, {});
    expect(again).toEqual({ richness: "visual", source: "chosen" });
    expect(new LessonPreferences(db).examDate(L)).toBe("2027-06-01");
  });

  it("a later choice replaces the fallback without losing the date", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    await saveFirstOpen(store, db, L, { examDate: "2027-06-01" });
    await saveFirstOpen(store, db, L, { richness: "full" });
    const prefs = new LessonPreferences(db);
    expect(prefs.get(L)).toEqual({ richness: "full", source: "chosen" });
    expect(prefs.examDate(L)).toBe("2027-06-01");
  });

  it("copies the date onto an existing learner record, and creates none otherwise", async () => {
    const db = openDatabase(":memory:");
    const empty = new MemoryStore();
    await saveFirstOpen(empty, db, L, { examDate: "2027-06-01" });
    expect(await empty.load(L)).toBeNull();
    const store = new MemoryStore();
    await store.save(emptyStudentData(L));
    await saveFirstOpen(store, db, L, { examDate: "2027-06-01" });
    expect((await store.load(L))?.learner.examDate).toBe("2027-06-01");
  });

  it("rejects impossible dates and unknown richness, saving nothing", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    for (const examDate of ["2027-02-30", "tomorrow", "2027-6-1", ""])
      await expect(saveFirstOpen(store, db, L, { examDate })).rejects.toThrow();
    await expect(saveFirstOpen(store, db, L, { richness: "huge" as never })).rejects.toThrow();
    expect(new LessonPreferences(db).get(L)).toBeUndefined();
  });

  it("keeps each learner's answers apart", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    await saveFirstOpen(store, db, "a", { richness: "full" });
    await saveFirstOpen(store, db, "b", {});
    const prefs = new LessonPreferences(db);
    expect(prefs.get("a")?.richness).toBe("full");
    expect(prefs.get("b")?.source).toBe("default");
  });
});
