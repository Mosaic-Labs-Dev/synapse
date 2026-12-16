import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkLinks,
  classifyDocument,
  DEFAULT_OPTIONS,
  emptyMap,
  extractLectureItems,
  loadTunables,
  MapStore,
  mergeLectureItems,
  migrate,
  MIGRATIONS_DIR,
  openDatabase,
  pickNext,
  proposeLinks,
  readPastPaper,
  readSyllabus,
  settingsFromTunables,
  storedCourseItems,
  TutorLog,
  utcNow,
  uuidv7,
  type MapData,
} from "../src/index.js";
import { PaperShares } from "../src/db/map-data.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

// Exercise the actual stages on the scripted fixture. No answer, weight,
// difficulty or file from a learner is involved.
async function extract(save: (course: MapData) => Promise<void>): Promise<MapData> {
  const { files, documents, llm } = geometryCourse();
  const tunables = await loadTunables();
  const choices = await Promise.all(documents.map((d) => classifyDocument(llm, d, tunables)));
  const syllabus = await readSyllabus(llm, files.outline);
  const lectures = await Promise.all(
    [files.first, files.second].map((d) => extractLectureItems(llm, d, syllabus.topics)),
  );
  const merged = await mergeLectureItems(llm, null, lectures, tunables);
  const items = merged.lectures.flatMap((l) => l.items);
  const links = checkLinks(merged.lectures, await proposeLinks(llm, merged.lectures));
  const paper = await readPastPaper(llm, files.paper, choices[1]!.year, items);
  const course = {
    files: choices.map(({ fileName, kind, year, number }) => ({ fileName, kind, year, number })),
    syllabus,
    map: { items, edges: links.edges, learnTogether: links.learnTogether },
    merges: merged.merges,
    linkLog: links.log,
    papers: [paper],
  };
  await save(course);
  return course;
}

function sample(): MapData {
  return {
    files: [{ fileName: "notes", kind: "lecture", number: null, year: null }],
    syllabus: {
      courseTitle: "Sample",
      source: "inferred",
      academicYear: null,
      examFormat: null,
      fileName: null,
      topics: [{ id: "first", title: "First", summary: "", lectures: ["notes"] }],
    },
    map: {
      items: [
        { id: "a", label: "First", topicId: "first", source: { fileName: "notes", pages: [5, 1] } },
        { id: "b", label: "Second" },
        { id: "c", label: "Third" },
      ],
      edges: [
        {
          from: "a",
          to: "c",
          source: "inferred",
          confidence: 0,
          ambiguous: false,
          anyOfGroup: "alternatives",
        },
        {
          from: "b",
          to: "c",
          source: "stated",
          confidence: 1,
          ambiguous: true,
          anyOfGroup: "alternatives",
        },
      ],
      learnTogether: [{ itemIds: ["b", "a"] }],
    },
    merges: [],
    linkLog: ["first", "second"],
    papers: [],
  };
}

it("validates every own allocation, including property names from JSON or a dictionary", () => {
  const ids = [...Object.getOwnPropertyNames(Object.prototype), "ordinary"];
  const dictionary: Record<string, number> = Object.create(null);
  for (const id of ids) dictionary[id] = 1 / ids.length;
  for (const input of [dictionary, JSON.parse(JSON.stringify(dictionary))]) {
    const parsed = PaperShares.parse(input);
    expect(Object.entries(parsed)).toStrictEqual(Object.entries(dictionary));
    expect(Object.hasOwn(parsed, "__proto__")).toBe(true);
  }
  expect(() => PaperShares.parse({ ["__proto__"]: "1" })).toThrow();
  expect(() => PaperShares.parse({ ["__proto__"]: -1 })).toThrow();
  expect(() => PaperShares.parse({ "": 1 })).toThrow();
  expect(() => PaperShares.parse([["ordinary", 1]])).toThrow();
});

describe("initial SQLite map", () => {
  let db: ReturnType<typeof openDatabase>;
  let learner: string;
  let store: MapStore;
  beforeEach(() => {
    db = openDatabase(":memory:");
    learner = new TutorLog(db).localLearner();
    store = new MapStore(db, learner);
  });
  afterEach(() => db.close());

  it("reads the completed extraction through a new store before calling the selector", async () => {
    const course = await extract(store.save);
    const reopened = new MapStore(db, learner);
    expect(reopened.read()).toEqual(course);
    expect(reopened.read()!.papers[0]!.itemShares).toEqual({
      "l1-area": 1 / 3,
      "l2-volume": 2 / 3,
    });
    expect(reopened.read()!.merges[0]!.merged.id).toBe("l2-base");
    expect(() => storedCourseItems(reopened, new Map())).toThrow(/marks at stake/);
    // Supply an explicit synthetic exam. A different weight from the
    // historical paper checks that the two have remained separate.
    const items = storedCourseItems(
      reopened,
      new Map([
        ["l1-area", { marks: 1, difficulty: 0 }],
        ["l2-volume", { marks: 0, difficulty: 0 }],
      ]),
    );
    expect(items.get("l1-area")!.dependents).toEqual(["l2-volume"]);
    expect(items.get("l2-volume")!.prerequisites).toEqual([{ itemId: "l1-area" }]);
    const belief = { ability: { mean: 0, uncertainty: 1 }, taught: true };
    const candidate = pickNext({
      items,
      beliefs: new Map([
        ["l1-area", belief],
        ["l2-volume", belief],
      ]),
      now: new Date("2026-03-01T00:00:00Z"),
      examDate: new Date("2026-03-08T00:00:00Z"),
      speedFactor: 1,
      focus: { gain: 1, accuracy: 1 },
      settings: settingsFromTunables(await loadTunables()),
      options: { ...DEFAULT_OPTIONS, sampling: "mean" },
      random: Math.random,
    });
    expect(candidate?.itemId).toBe("l1-area");
  });

  it("retains ordered pages, missing fields, alternative prerequisites and independent learn-together groups", async () => {
    expect(store.readMap()).toBeNull();
    expect(() => storedCourseItems(store, new Map())).toThrow(/No stored course/);
    const course = sample();
    await store.save(course);
    expect(store.read()).toStrictEqual(course);
    const items = storedCourseItems(
      store,
      new Map(course.map.items.map((i) => [i.id, { marks: 1, difficulty: 0 }])),
    );
    expect(items.get("c")!.prerequisites).toEqual([
      { itemId: "a", anyOfGroup: "alternatives" },
      { itemId: "b", anyOfGroup: "alternatives" },
    ]);
    expect(items.get("a")!.prerequisites).toEqual([]);
    const estimates = new Map([["a", { marks: 1, difficulty: NaN }]]);
    expect(() => storedCourseItems(store, estimates)).toThrow(/reference difficulty/);
  });

  it("keeps property names as ordinary item IDs without paper evidence", async () => {
    const course = sample();
    const ids = ["__proto__", "constructor", "area"];
    course.map = { items: ids.map((id) => ({ id, label: id })), edges: [], learnTogether: [] };
    await store.save(course);
    expect(store.read()).toStrictEqual(course);
    const items = storedCourseItems(
      store,
      new Map(ids.map((id) => [id, { marks: 1, difficulty: 0 }])),
    );
    expect([...items.keys()]).toEqual(ids);
  });

  it("rejects an empty course and still accepts the learner's first complete map", async () => {
    const course = sample();
    await expect(store.save({ ...course, map: emptyMap() })).rejects.toThrow(
      "Cannot publish an empty course",
    );
    expect(store.read()).toBeNull();
    expect(store.readMap()).toBeNull();

    await store.save(course);
    expect(store.read()).toStrictEqual(course);
  });

  it("refuses incomplete or nonnumeric paper allocations before publishing a map", async () => {
    const course = sample();
    course.map = { items: [{ id: "__proto__", label: "Area" }], edges: [], learnTogether: [] };
    course.files.push({ fileName: "paper", kind: "past-paper", year: null, number: null });
    course.papers.push({
      fileName: "paper",
      year: null,
      sections: [],
      parts: [{ id: "Q", question: "Q", label: "", text: "Area?", share: 1 }],
      tags: [{ partId: "Q", primary: ["__proto__"], secondary: [] }],
      unmapped: [],
      rejectedTags: [],
      itemShares: {},
    });
    await expect(store.save(course)).rejects.toThrow(/Paper shares/);
    expect(store.read()).toBeNull();
    course.map.items[0]!.id = "area";
    course.papers[0]!.tags[0]!.primary = ["area"];
    course.papers[0]!.itemShares = { area: Number.NaN };
    await expect(store.save(course)).rejects.toThrow();
    expect(store.readMap()).toBeNull();
  });

  it("permits repeated part keys on different papers and rolls back a bad secondary tag", async () => {
    const data = await extract(async () => {});
    const copy = structuredClone(data.papers[0]!);
    copy.fileName = "Other.pdf";
    data.papers.push(copy);
    data.files.push({ fileName: copy.fileName, kind: "past-paper", number: null, year: copy.year });
    copy.tags[0]!.secondary.push("absent");
    await expect(store.save(data)).rejects.toThrow(/FOREIGN KEY/);
    expect(store.read()).toBeNull();
    expect(db.prepare("SELECT * FROM paper_parts").all()).toEqual([]);
    copy.tags[0]!.secondary.pop();
    await store.save(data);
    expect(store.read()).toEqual(data);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("keeps equal keys separate, rejects cross-learner references and never replaces a map", async () => {
    const other = uuidv7(),
      now = utcNow();
    db.prepare("INSERT INTO learners (id,created_at,updated_at) VALUES (?,?,?)").run(
      other,
      now,
      now,
    );
    const second = new MapStore(db, other);
    const first = sample();
    await store.save(first);
    expect(second.read()).toBeNull();
    const another = sample();
    another.map.items[0]!.label = "A different idea";
    await second.save(another);
    await expect(store.save(another)).rejects.toThrow(/UNIQUE/);
    expect(() =>
      db.prepare("UPDATE items SET learner_id = ? WHERE learner_id = ?").run(other, learner),
    ).toThrow(/FOREIGN KEY/);
    expect(store.read()).toStrictEqual(first);
    expect(second.read()).toStrictEqual(another);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it.each<[string, (data: MapData) => void]>([
    ["duplicate item", (data: MapData) => data.map.items.push(data.map.items[0]!)],
    ["duplicate topic", (data: MapData) => data.syllabus.topics.push(data.syllabus.topics[0]!)],
    ["missing topic", (data: MapData) => (data.map.items[0]!.topicId = "absent")],
    ["missing group member", (data: MapData) => data.map.learnTogether[0]!.itemIds.push("missing")],
    ["missing prerequisite", (data: MapData) => (data.map.edges[0]!.from = "missing")],
  ])("rolls back a %s while preserving the outer transaction", async (_, change) => {
    const data = sample();
    change(data);
    db.exec("BEGIN");
    const log = new TutorLog(db);
    log.addNote(learner, "Prior observation");
    await expect(store.save(data)).rejects.toThrow(/UNIQUE|FOREIGN KEY/);
    expect(db.isTransaction).toBe(true);
    expect(store.read()).toBeNull();
    expect(log.notes(learner)[0]?.note).toBe("Prior observation");
    await store.save(sample());
    db.exec("ROLLBACK");
    expect(store.read()).toBeNull();
  });
});

it("adds the map tables to a populated 0002 database without changing chat history", async () => {
  const dir = mkdtempSync(join(tmpdir(), "map-upgrade-"));
  try {
    for (const file of [
      "0001_learners_questions_answers_notes.sql",
      "0002_sessions_attempts_marks.sql",
    ]) {
      copyFileSync(join(MIGRATIONS_DIR, file), join(dir, file));
    }
    const db = openDatabase(":memory:", dir);
    try {
      const log = new TutorLog(db);
      const learner = log.localLearner();
      log.addAnswer(learner, "Area?", "3");
      const history = log.answers(learner);
      expect(migrate(db)).toContain(4);
      expect(migrate(db)).toEqual([]);
      const store = new MapStore(db, learner);
      await store.save(sample());
      expect(store.read()).toStrictEqual(sample());
      expect(log.answers(learner)).toEqual(history);
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
