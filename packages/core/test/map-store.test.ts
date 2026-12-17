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
  extractMap,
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
  UncoveredSectionsError,
  utcNow,
  uuidv7,
  type ExtractedCourse,
  type LlmClient,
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

// Exercise the real save payload. Add headings only to the first lecture reply
// so the paper and all of its tags remain valid.
async function geometryWithGaps(titles: string[]): Promise<ExtractedCourse> {
  const { llm, documents } = geometryCourse();
  let firstLecture = true;
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (firstLecture && data.sections && data.items) {
        firstLecture = false;
        for (const title of titles) data.sections.push({ ...data.sections[0], title });
        return { text: JSON.stringify(data) };
      }
      return reply;
    },
  };
  let course!: ExtractedCourse;
  await extractMap(client, documents, emptyMap(), {
    async save(result) {
      course = result;
    },
  });
  expect(course.uncoveredSections).toEqual(
    titles.map((title) => ({ fileName: "L1.pdf", title, firstPage: 2, lastPage: 2 })),
  );
  expect(course.papers[0]).toMatchObject({
    unmapped: [],
    rejectedTags: [],
    itemShares: { "l1-area": 1 / 3, "l2-volume": 2 / 3 },
  });
  return course;
}

describe("section coverage at SQLite publication", () => {
  let dir: string;
  let db: ReturnType<typeof openDatabase>;
  let learner: string;
  let store: MapStore;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "map-coverage-"));
    db = openDatabase(join(dir, "course.sqlite"));
    learner = new TutorLog(db).localLearner();
    store = new MapStore(db, learner);
  });
  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  // Includes writes later rolled back. A rejected diagnostic must precede them.
  const changes = () => db.prepare("SELECT total_changes() AS n").get();
  const ledger = () => db.prepare("SELECT * FROM schema_migrations ORDER BY version").all();
  function reopen() {
    const versions = ledger();
    db.close();
    db = openDatabase(join(dir, "course.sqlite"));
    store = new MapStore(db, learner);
    expect(ledger()).toEqual(versions);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  }

  it.each<[string, (map: MapData["map"]) => void, RegExp]>([
    [
      "a prerequisite cycle",
      ({ edges }) => {
        const edge = edges[0]!;
        edges.push({ ...edge, from: edge.to, to: edge.from });
      },
      /prerequisite cycle/,
    ],
    ["a self-link", ({ edges }) => (edges[0]!.from = edges[0]!.to), /prerequisite cycle/],
    ["a missing pointer", ({ items }) => delete items[1]!.source, /source/],
    ["a missing quote", ({ items }) => delete items[1]!.sourceQuote, /source/],
    ["an empty quote", ({ items }) => (items[1]!.sourceQuote = ""), /source/],
    ["a blank quote", ({ items }) => (items[1]!.sourceQuote = " \n\t "), /source/],
  ])("rejects %s before writing a new or existing course", async (_, change, error) => {
    const course = await geometryWithGaps([]);
    change(course.map);
    const before = changes();
    await expect(store.save(course)).rejects.toThrow(error);
    expect(changes()).toEqual(before);
    expect(store.read()).toBeNull();

    const original = sample();
    await store.save(original);
    const saved = changes();
    await expect(store.save(course)).rejects.toThrow(error);
    expect(changes()).toEqual(saved);
    reopen();
    expect(store.read()).toStrictEqual(original);
    expect(store.readMap()).toStrictEqual(original.map);
  });

  it("accepts a standalone item with a source and preserves the quote verbatim", async () => {
    const course = sample();
    const item = { ...course.map.items[0]!, sourceQuote: " A passage from the notes. " };
    course.map = { items: [item], edges: [], learnTogether: [] };
    await store.save({ ...course, uncoveredSections: [] });
    reopen();
    expect(store.read()).toStrictEqual(course);
  });

  it("reads older cyclic maps without permitting a new cyclic write, even without coverage", async () => {
    const course = sample();
    await store.save(course);
    // Simulate a map written before the publication guard. The schema allows this pair.
    db.exec("UPDATE item_links SET from_key = 'c', to_key = 'a' WHERE position = 1");
    Object.assign(course.map.edges[1]!, { from: "c", to: "a" });
    reopen();
    expect(store.read()).toStrictEqual(course);
    expect(store.readMap()).toStrictEqual(course.map);
    await expect(store.save(course)).rejects.toThrow(/prerequisite cycle/);
  });

  it("accepts an explicitly empty gap list without inventing coverage on read", async () => {
    const course = await geometryWithGaps([]);
    await store.save(course);
    reopen();
    const saved = store.read();
    expect(saved?.map).toEqual(course.map);
    expect(saved?.papers).toEqual(course.papers);
    expect(saved).not.toHaveProperty("uncoveredSections");
  });

  it("keeps coverage unknown for a legacy caller with no diagnostic", async () => {
    await store.save(sample());
    reopen();
    expect(store.read()).toStrictEqual(sample());
    expect(store.read()).not.toHaveProperty("uncoveredSections");
  });

  it.each([{ titles: ["Uncovered"] }, { titles: ["Uncovered", "Also missing"] }])(
    "refuses $titles before writing even when the paper is fully tagged",
    async ({ titles }) => {
      const course = await geometryWithGaps(titles);
      const before = changes();
      await expect(store.save(course)).rejects.toThrow(/uncoveredSections/);
      expect(changes()).toEqual(before);
      reopen();
      expect(store.read()).toBeNull();
      expect(store.readMap()).toBeNull();
    },
  );

  it("names each gap's file, heading and pages in the refusal", async () => {
    const course = await geometryWithGaps(["Uncovered", "Also missing"]);
    const error = await store.save(course).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UncoveredSectionsError);
    const { sections, message } = error as UncoveredSectionsError;
    expect(sections).toEqual(course.uncoveredSections);
    expect(sections).not.toBe(course.uncoveredSections);
    for (const s of course.uncoveredSections) {
      expect(message).toContain(s.fileName);
      expect(message).toContain(s.title);
      expect(message).toContain(`pages ${s.firstPage}-${s.lastPage}`);
    }
  });

  it("rejects malformed diagnostics including an explicitly undefined field", async () => {
    const before = changes();
    const malformed = [
      undefined,
      null,
      false,
      "",
      { length: 0 },
      [{}],
      [{ fileName: "a.pdf", title: "T", firstPage: "1", lastPage: 2 }],
    ];
    for (const uncoveredSections of malformed) {
      // @ts-expect-error Simulate an untyped caller at this boundary.
      const error = await store.save({ ...sample(), uncoveredSections }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(/uncoveredSections/);
      // Only well-formed gap reports carry locations (ADR-0122).
      expect(error).not.toBeInstanceOf(UncoveredSectionsError);
    }
    expect(changes()).toEqual(before);
    reopen();
    expect(store.read()).toBeNull();
  });

  it.each([false, true])(
    "preserves course and ledger on invalid references (existing %s)",
    async (existing) => {
      if (existing) await store.save(sample());
      const original = store.read();
      const versions = ledger();
      const before = changes();
      const gaps = await geometryWithGaps(["Missing source"]);
      gaps.uncoveredSections[0]!.fileName = "unknown.pdf";
      await expect(store.save(gaps)).rejects.toThrow(/uncoveredSections/);
      expect(changes()).toEqual(before);

      const course = await geometryWithGaps([]);
      course.map.edges[0]!.from = "unknown";
      await expect(store.save(course)).rejects.toThrow(existing ? /UNIQUE/ : /FOREIGN KEY/);
      reopen();
      expect(ledger()).toEqual(versions);
      expect(store.read()).toStrictEqual(original);
      expect(store.readMap()).toEqual(original?.map ?? null);
    },
  );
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
      const learner = uuidv7();
      // The learner an older install made, before access keys (0020) existed.
      db.prepare("INSERT INTO learners (id, created_at, updated_at) VALUES (?, ?, ?)").run(
        learner,
        utcNow(),
        utcNow(),
      );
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
