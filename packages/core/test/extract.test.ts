import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  CourseValidationError,
  emptyMap,
  extractMap,
  FakeLlm,
  initialCourse,
  JsonFileStore,
  undoMerge,
  validateExtractedMap,
  type ExtractedCourse,
  type LlmClient,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

it("publishes a completed map with reversible merges and the actual tagged paper", async () => {
  const { llm, documents, replyCount } = geometryCourse();
  const steps: string[] = [];
  const dir = await mkdtemp(join(tmpdir(), "synapse-upload-"));
  const writer = initialCourse(dir, "dev");
  await writer.checkAvailable();
  const map = await extractMap(llm, documents, emptyMap(), {
    progress(step) {
      steps.push(step);
    },
    async confirmFiles(files, gaps) {
      expect(gaps).toEqual([]);
      expect(llm.requests).toHaveLength(documents.length);
      return files;
    },
    async save(result) {
      expect(steps).toEqual([
        "classify",
        "syllabus",
        "items",
        "merge",
        "links",
        "validate",
        "papers",
      ]);
      expect(llm.requests).toHaveLength(replyCount);
      expect(result.syllabus.source).toBe("uploaded");
      expect(result.papers[0]?.itemShares).toEqual({ "l1-area": 1 / 3, "l2-volume": 2 / 3 });
      expect(undoMerge(result.map.items, result.merges[0]!).map((i) => i.id)).toContain("l2-base");
      const outcomes = await Promise.allSettled([writer.save(result), writer.save(result)]);
      expect(outcomes.map((o) => o.status).sort()).toEqual(["fulfilled", "rejected"]);
      await expect(writer.checkAvailable()).rejects.toThrow(/already exists/);
      await expect(writer.save({ ...result, map: emptyMap() })).rejects.toThrow(/already exists/);
    },
  });
  expect(map.items.map((i) => i.id)).toEqual(["l1-area", "l2-volume"]);
  expect(map.edges).toMatchObject([{ from: "l1-area", to: "l2-volume", source: "stated" }]);
  expect(await readdir(dir)).toEqual(["dev.json"]);
  expect(JSON.parse(await readFile(join(dir, "dev.json"), "utf8")).extraction.papers[0].year).toBe(
    2025,
  );
  expect((await new JsonFileStore(dir).load("dev"))?.map).toEqual(map);
});

it("rejects replacements, duplicate names, and unreadable pages before initial model use", async () => {
  const { llm, documents, files } = geometryCourse();
  await expect(
    extractMap(llm, documents, { ...emptyMap(), items: [{ id: "old", label: "Old" }] }),
  ).rejects.toThrow(/saved course/);
  await expect(extractMap(llm, [files.first, files.first], emptyMap())).rejects.toThrow(
    /distinct names/,
  );
  await expect(extractMap(llm, [{ ...files.first, pages: [" "] }], emptyMap())).rejects.toThrow(
    /readable text/,
  );
  expect(llm.requests).toHaveLength(0);
});

it("checks edited choices before the next step", async () => {
  const { llm, documents } = geometryCourse();
  await expect(
    extractMap(llm, documents, emptyMap(), {
      async confirmFiles(choices) {
        return choices.map((choice) => ({ ...choice, year: null }));
      },
    }),
  ).rejects.toThrow(/exam year/);
  expect(llm.requests).toHaveLength(documents.length);
});

it.each(["mark-scheme", "supervision"])("rejects an unsupported %s after review", async (kind) => {
  const { llm, documents } = geometryCourse();
  const save = vi.fn();
  await expect(
    extractMap(llm, documents, emptyMap(), {
      async confirmFiles(choices) {
        return choices.map((file) => (file.kind === "past-paper" ? { ...file, kind } : file));
      },
      save,
    }),
  ).rejects.toThrow(/not supported/);
  expect(llm.requests).toHaveLength(documents.length);
  expect(save).not.toHaveBeenCalled();
});

it.each([
  ["grounding", /passages/],
  ["no items", /No lecture items/],
  ["invalid section", /section references/],
  ["invalid pages", /section references/],
  ["overlapping items", /Item IDs overlap/],
  ["duplicate paper parts", /Paper part IDs overlap/],
] as const)("keeps %s failures out of storage", async (reason, problem) => {
  const { llm, documents, files } = geometryCourse();
  if (reason === "grounding") files.first.pages[1] = "Unrelated text";
  // Different filenames can normalise to the same item ID prefix.
  if (reason === "overlapping items") files.second.name = "l1.pdf";
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (data.items) {
        if (reason === "no items") data.items = [];
        if (reason === "invalid section") data.items[0].section = data.sections.length;
        if (reason === "invalid pages") data.sections[0].lastPage = Number.MAX_SAFE_INTEGER;
        if (reason === "overlapping items") data.items[0].slug = "area";
      }
      if (reason === "duplicate paper parts" && data.questions)
        data.questions[0].parts[1].label = "(a)";
      return { text: JSON.stringify(data) };
    },
  };
  const save = vi.fn<(result: ExtractedCourse) => Promise<void>>();
  await expect(extractMap(client, documents, emptyMap(), { save })).rejects.toThrow(problem);
  expect(save).not.toHaveBeenCalled();
});

it("rejects an orphan and a wrong-page quote even on an item later merged away", async () => {
  const { llm, documents } = geometryCourse();
  const save = vi.fn();
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (data.items?.[0].slug === "base") {
        data.items[0].section = data.sections.length;
        data.items[0].pages = [1];
      }
      return { text: JSON.stringify(data) };
    },
  };
  await expect(extractMap(client, documents, emptyMap(), { save })).rejects.toMatchObject({
    problems: [
      { kind: "orphan", itemId: "l2-base" },
      { kind: "passage", itemId: "l2-base" },
    ],
  });
  expect(save).not.toHaveBeenCalled();
});

it("checks directed cycles separately from independent items and learn-together groups", async () => {
  const { llm, documents } = geometryCourse();
  const map = await extractMap(llm, documents, emptyMap());
  const edge = map.edges[0]!;
  const learnTogether = [{ itemIds: [edge.from, edge.to] }];
  expect(validateExtractedMap({ ...map, edges: [], learnTogether }, [])).toEqual([]);
  const reverse = { ...edge, from: edge.to, to: edge.from };
  for (const edges of [[edge, reverse], [{ ...edge, to: edge.from }]]) {
    expect(validateExtractedMap({ ...map, edges }, [])).toEqual([{ kind: "cycle" }]);
  }
  delete map.items[0]!.source;
  expect(validateExtractedMap(map, [])).toEqual([{ kind: "passage", itemId: "l1-area" }]);
});

it("checks every supplied part and both tag lists against surviving items", async () => {
  const { llm, documents } = geometryCourse();
  const save = vi.fn<(course: ExtractedCourse) => Promise<void>>();
  const map = await extractMap(llm, documents, emptyMap(), { save });
  const { papers } = save.mock.calls[0]![0];
  const paper = papers[0]!;
  const conflict = { partId: "Q1(a)", primary: ["l2-volume"], secondary: [] };
  expect(validateExtractedMap(map, [{ ...paper, tags: [...paper.tags, conflict] }])).toEqual([
    { kind: "unmapped", fileName: "Exam.pdf", partId: "Q1(a)" },
  ]);
  paper.tags.shift();
  const tag = paper.tags[0]!;
  tag.primary.push("l2-base");
  tag.secondary.push("absent");
  expect(validateExtractedMap(map, papers)).toEqual([
    { kind: "tag", fileName: "Exam.pdf", partId: "Q1(b)", itemId: "l2-base" },
    { kind: "tag", fileName: "Exam.pdf", partId: "Q1(b)", itemId: "absent" },
    { kind: "unmapped", fileName: "Exam.pdf", partId: "Q1(a)" },
  ]);
  tag.primary = [];
  tag.secondary = ["l1-area"];
  expect(validateExtractedMap(map, papers)).toContainEqual({
    kind: "unmapped",
    fileName: "Exam.pdf",
    partId: "Q1(b)",
  });
});

it.each([
  { primary: ["l2-base"], secondary: ["absent"], rejected: ["l2-base", "absent"] },
  { primary: ["l2-volume"], secondary: [], rejected: [] },
  { primary: ["l1-area"], secondary: ["l2-volume"], rejected: [] },
])(
  "blocks conflicting rows for one supplied part ($primary, $secondary)",
  async ({ primary, secondary, rejected }) => {
    const { llm, documents } = geometryCourse();
    const client: LlmClient = {
      async complete(request) {
        const reply = JSON.parse((await llm.complete(request)).text);
        reply.parts?.push({ partId: "Q1(a)", primary, secondary });
        return { text: JSON.stringify(reply) };
      },
    };
    const save = vi.fn();
    await expect(extractMap(client, documents, emptyMap(), { save })).rejects.toMatchObject({
      papers: [
        {
          unmapped: ["Q1(a)"],
          rejectedTags: rejected.map((itemId) => ({ partId: "Q1(a)", itemId })),
          itemShares: { "l2-volume": 2 / 3 },
        },
      ],
    });
    expect(save).not.toHaveBeenCalled();
  },
);

it("retains paper diagnostics without publishing or changing a saved course", async () => {
  const dir = await mkdtemp(join(tmpdir(), "synapse-validation-"));
  const writer = initialCourse(dir, "dev");
  const prior = geometryCourse();
  await extractMap(prior.llm, prior.documents, emptyMap(), { save: writer.save });
  const saved = await readFile(join(dir, "dev.json"));
  const { llm, documents } = geometryCourse();
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (data.parts) {
        data.parts[0].primary = ["unknown"];
        data.parts[1].secondary.push("private-id");
      }
      return { text: JSON.stringify(data) };
    },
  };
  const save = vi.fn(writer.save);
  const failure = await extractMap(client, documents, emptyMap(), { save }).catch(
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(CourseValidationError);
  if (!(failure instanceof CourseValidationError)) throw failure;
  expect(failure.message).toMatch(/past-paper tags/);
  expect(failure.message).not.toMatch(/private-id|unknown|Exam.pdf/);
  expect(save).not.toHaveBeenCalled();
  expect(await readFile(join(dir, "dev.json"))).toEqual(saved);
  const paper = failure.papers[0]!;
  expect(paper.unmapped).toEqual(["Q1(a)"]);
  expect(paper.rejectedTags).toEqual([
    { partId: "Q1(a)", itemId: "unknown" },
    { partId: "Q1(b)", itemId: "private-id" },
  ]);
  expect(paper.tags[0]).toEqual({ partId: "Q1(a)", primary: [], secondary: [] });
  expect(paper.tags[1]?.secondary).toEqual(["l1-area"]);
  expect(paper.itemShares).toEqual({ "l2-volume": 2 / 3 });
});

it.each([true, false])(
  "asks about inferred topics before saving the course (accept = %s)",
  async (accept) => {
    const lecture = { name: "Areas.pdf", pages: ["The area is length times width."] };
    const fake = new FakeLlm([
      JSON.stringify({
        kind: "lecture",
        title: "Areas",
        description: "A lesson",
        year: null,
        number: 1,
        numberEnd: Number.MAX_SAFE_INTEGER,
        confidence: 1,
        reason: "Lecture heading",
      }),
      JSON.stringify({
        sections: [{ title: "Area", firstPage: 1, lastPage: 1 }],
        items: [
          {
            slug: "area",
            label: "Area",
            section: 0,
            subtopic: "Area",
            pages: [1],
            sourceQuote: lecture.pages[0],
            exampleQuestion: "How do you find the area of a rectangle?",
            topicId: null,
          },
        ],
      }),
      JSON.stringify({ links: [] }),
      JSON.stringify({
        courseTitle: "Geometry",
        topics: [{ index: 0, title: "Areas", summary: "Area" }],
      }),
    ]);
    const save = vi.fn(async () => {});
    const result = extractMap(fake, [lecture], emptyMap(), {
      async confirmFiles(choices, gaps) {
        expect(gaps.map((g) => g.kind)).toEqual(["no-syllabus", "no-past-papers"]);
        return choices;
      },
      async confirmInferred(syllabus) {
        expect(syllabus.source).toBe("inferred");
        expect(save).not.toHaveBeenCalled();
        return accept;
      },
      save,
    });
    if (accept) {
      await expect(result).resolves.toMatchObject({ items: [{ topicId: "areas" }] });
      expect(save).toHaveBeenCalledOnce();
    } else {
      await expect(result).rejects.toThrow(/Confirm the inferred/);
      expect(save).not.toHaveBeenCalled();
    }
  },
);
