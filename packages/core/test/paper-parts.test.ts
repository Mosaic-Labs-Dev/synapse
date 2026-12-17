// Full part wording, printed marks and the timed-conditions choice (#402, ADR-0044).
import { describe, expect, it } from "vitest";
import {
  checkLinks,
  classifyDocument,
  emptyMap,
  extractMap,
  extractLectureItems,
  fullTexts,
  itemSharesFrom,
  loadTunables,
  MapStore,
  mergeLectureItems,
  openDatabase,
  proposeLinks,
  readPastPaper,
  readSyllabus,
  TutorLog,
  type MapData,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

async function course(): Promise<MapData> {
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
  return {
    files: choices.map(({ fileName, kind, year, number }) => ({ fileName, kind, year, number })),
    syllabus,
    map: { items, edges: links.edges, learnTogether: links.learnTogether },
    merges: merged.merges,
    linkLog: links.log,
    papers: [paper],
  };
}

async function setup() {
  const db = openDatabase(":memory:");
  const learner = new TutorLog(db).localLearner();
  const store = new MapStore(db, learner);
  const data = await course();
  await store.save(data);
  return { db, learner, store, data };
}

describe("fullTexts", () => {
  const page = "1. A box.\n(a)  Find the\narea.  [1 mark]\n(b) Find the volume. [2 marks]";

  it("cuts each part from the page text between its first and last words", () => {
    expect(
      fullTexts(page, [
        { starts: "(a) Find the", ends: "[1 mark]" },
        { starts: "(b) Find", ends: "[2 marks]" },
      ]),
    ).toEqual(["(a)  Find the\narea.  [1 mark]", "(b) Find the volume. [2 marks]"]);
  });

  it("matches across differences in whitespace only", () => {
    expect(fullTexts(page, [{ starts: "(a) Find   the area.", ends: "mark]" }])).toEqual([
      "(a)  Find the\narea.  [1 mark]",
    ]);
  });

  it("gives null rather than guessing when the words aren't on the page", () => {
    expect(
      fullTexts(page, [
        { starts: "(a) Calculate", ends: "[1 mark]" },
        { starts: "(b) Find", ends: "[3 marks]" },
        { starts: null, ends: "[2 marks]" },
        {},
      ]),
    ).toEqual([null, null, null, null]);
  });

  it("finds parts in order, so a repeated phrase matches the later part", () => {
    const repeated = "(a) Find x. [1]\n(b) Find x. [1]";
    expect(
      fullTexts(repeated, [
        { starts: "(a) Find", ends: "[1]" },
        { starts: "Find x.", ends: "[1]" },
      ]),
    ).toEqual(["(a) Find x. [1]", "Find x. [1]"]);
  });
});

describe("stored paper parts", () => {
  it("keeps the full wording and printed marks next to the short ask", async () => {
    const { store, data } = await setup();
    expect(data.papers[0]!.parts.map((p) => [p.marks, p.fullText])).toEqual([
      [1, "(a) Find the area of its base. [1 mark]"],
      [2, "(b) Calculate its volume. [2 marks]"],
    ]);
    const [paper] = store.paperParts();
    expect(paper).toMatchObject({ fileName: "Exam.pdf", year: 2025, reservation: null });
    expect(paper!.parts).toEqual([
      expect.objectContaining({
        id: "Q1(a)",
        text: "Find the area of its base.",
        marks: 1,
        fullText: "(a) Find the area of its base. [1 mark]",
      }),
      expect.objectContaining({ id: "Q1(b)", marks: 2 }),
    ]);
    expect(store.read()).toEqual(data);
  });

  it("reads rows without the new fields as null or absent", async () => {
    const { db, store, data } = await setup();
    db.exec("UPDATE paper_parts SET full_text = NULL, printed_marks = NULL");
    expect(store.paperParts()[0]!.parts.every((p) => p.fullText === null && p.marks === null)).toBe(
      true,
    );
    const parts = store.read()!.papers[0]!.parts;
    expect(parts.map((p) => "fullText" in p || "marks" in p)).toEqual([false, false]);
    expect(parts.map((p) => p.id)).toEqual(data.papers[0]!.parts.map((p) => p.id));
  });
});

describe("timed-conditions choice", () => {
  it("starts unset, and an unset paper's parts are withheld like reserved ones", async () => {
    const { store } = await setup();
    expect(store.reservedPaperParts().map((p) => p.id)).toEqual(["Q1(a)", "Q1(b)"]);
  });

  it("lets the student save, allow and clear a paper", async () => {
    const { store } = await setup();
    store.setPaperReservation("Exam.pdf", "practice");
    expect(store.paperParts()[0]!.reservation).toBe("practice");
    expect(store.reservedPaperParts()).toEqual([]);
    store.setPaperReservation("Exam.pdf", "timed");
    expect(store.paperParts()[0]!.reservation).toBe("timed");
    expect(store.reservedPaperParts()).toHaveLength(2);
    store.setPaperReservation("Exam.pdf", null);
    expect(store.paperParts()[0]!.reservation).toBeNull();
  });

  it("refuses an unknown file, a file that isn't a past paper and a bad choice", async () => {
    const { store } = await setup();
    expect(() => store.setPaperReservation("Missing.pdf", "timed")).toThrow(/No past paper/);
    expect(() => store.setPaperReservation("L1.pdf", "timed")).toThrow(/No past paper/);
    expect(() => store.setPaperReservation("Exam.pdf", "yes" as never)).toThrow(/Expected/);
  });

  it("keeps each learner's choice to their own course", async () => {
    const { db, store } = await setup();
    const other = new MapStore(db, "someone-else");
    expect(() => other.setPaperReservation("Exam.pdf", "practice")).toThrow(/No course/);
    expect(other.paperParts()).toEqual([]);
    expect(store.paperParts()[0]!.reservation).toBeNull();
  });
});

describe("choice made at upload", () => {
  it("stores a choice confirmed with the files and reads it back", async () => {
    const db = openDatabase(":memory:");
    const store = new MapStore(db, new TutorLog(db).localLearner());
    const data = await course();
    const paper = data.files.findIndex((f) => f.kind === "past-paper");
    data.files[paper] = { ...data.files[paper]!, reservation: "practice" };
    await store.save(data);
    expect(store.paperParts()[0]!.reservation).toBe("practice");
    expect(store.reservedPaperParts()).toEqual([]);
    expect(store.read()!.files[paper]!.reservation).toBe("practice");
    expect(store.read()!.files.filter((f) => "reservation" in f)).toHaveLength(1);
  });

  it("refuses a choice on a file that isn't a past paper", async () => {
    const db = openDatabase(":memory:");
    const store = new MapStore(db, new TutorLog(db).localLearner());
    const data = await course();
    const lecture = data.files.findIndex((f) => f.kind === "lecture");
    data.files[lecture] = { ...data.files[lecture]!, reservation: "timed" };
    await expect(store.save(data)).rejects.toThrow(/Only a past paper/);
  });

  it("is refused by extraction on a file that isn't a past paper", async () => {
    const { documents, llm } = geometryCourse();
    await expect(
      extractMap(llm, documents, emptyMap(), {
        tunables: await loadTunables(),
        confirmFiles: async (choices) =>
          choices.map((c) => (c.kind === "lecture" ? { ...c, reservation: "timed" } : c)),
        save: async () => {},
      }),
    ).rejects.toThrow(/Only a past paper/);
  });
});

describe("guessed paper tags (#539)", () => {
  it("keeps the guess mark through the store and allows parts with no item", async () => {
    const db = openDatabase(":memory:");
    const store = new MapStore(db, new TutorLog(db).localLearner());
    const data = await course();
    const paper = data.papers[0]!;
    paper.tags[0] = { ...paper.tags[0]!, primary: [paper.tags[1]!.primary[0]!], guessed: true };
    paper.tags[1] = { ...paper.tags[1]!, primary: [], secondary: [] };
    paper.unmapped = [paper.tags[1]!.partId];
    paper.rejectedTags = [{ partId: paper.tags[1]!.partId, itemId: "made-up" }];
    paper.itemShares = itemSharesFrom(paper.parts, paper.tags);
    await store.save(data);
    const saved = (await store.read())!.papers[0]!;
    expect(saved.tags[0]!.guessed).toBe(true);
    expect(saved.tags[1]).toEqual({ partId: paper.tags[1]!.partId, primary: [], secondary: [] });
    expect(saved.unmapped).toEqual([paper.tags[1]!.partId]);
  });

  it.each([
    [
      "a guess with two primary items",
      (p: MapData["papers"][number]) => {
        p.tags[0] = {
          ...p.tags[0]!,
          primary: [p.tags[0]!.primary[0]!, p.tags[1]!.primary[0]!],
          guessed: true,
        };
        p.itemShares = itemSharesFrom(p.parts, p.tags);
      },
    ],
    [
      "a part without items missing from the unmapped list",
      (p: MapData["papers"][number]) => {
        p.tags[1] = { ...p.tags[1]!, primary: [], secondary: [] };
        p.itemShares = itemSharesFrom(p.parts, p.tags);
      },
    ],
  ])("refuses %s", async (_, change) => {
    const db = openDatabase(":memory:");
    const store = new MapStore(db, new TutorLog(db).localLearner());
    const data = await course();
    change(data.papers[0]!);
    await expect(store.save(data)).rejects.toThrow();
    expect(await store.read()).toBeNull();
  });
});
