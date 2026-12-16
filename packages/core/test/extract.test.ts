import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  emptyMap,
  extractMap,
  FakeLlm,
  initialCourse,
  JsonFileStore,
  undoMerge,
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

it.each(["mark-scheme", "supervision"])(
  "reviews a %s but will not publish an unsupported claim",
  async (kind) => {
    const { llm, documents } = geometryCourse();
    const save = vi.fn();
    const client: LlmClient = {
      async complete(request) {
        if (llm.requests.length === documents.length + 3) {
          return {
            text: JSON.stringify({
              sections: [{ title: "Methods", firstPage: 1, lastPage: 1 }],
              items: [
                {
                  slug: "area",
                  label: "Use square units",
                  section: 0,
                  subtopic: "Dimensions",
                  pages: [1],
                  sourceQuote: "Multiply a length by a width to give an area in square units.",
                  exampleQuestion:
                    "What dimensions would you use to describe the surface area of a cube?",
                  topicId: null,
                },
              ],
            }),
          };
        }
        return llm.complete(request);
      },
    };
    await expect(
      extractMap(client, documents, emptyMap(), {
        async confirmFiles(choices) {
          return choices.map((file) => (file.kind === "past-paper" ? { ...file, kind } : file));
        },
        save,
      }),
    ).rejects.toThrow(/passages/);
    expect(llm.requests).toHaveLength(documents.length + 3);
    expect(save).not.toHaveBeenCalled();
  },
);

it("retains a missing exam year as unknown during automatic course setup", async () => {
  const { llm, documents } = geometryCourse();
  const save = vi.fn<(course: ExtractedCourse) => Promise<void>>();
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (data.kind === "past-paper") data.year = null;
      return { text: JSON.stringify(data) };
    },
  };
  await extractMap(client, documents, emptyMap(), { automatic: true, save });
  expect(save.mock.calls[0]![0].papers).toMatchObject([{ year: null, fileName: "Exam.pdf" }]);
});

it("infers a single outline when multiple syllabus files compete without asking the learner to choose", async () => {
  const { llm, documents } = geometryCourse();
  const save = vi.fn<(course: ExtractedCourse) => Promise<void>>();
  const client: LlmClient = {
    async complete(request) {
      if (llm.requests.length === 4) {
        await llm.complete(request);
        return {
          text: JSON.stringify({
            kind: "syllabus",
            title: "Old outline",
            description: "Outline",
            year: null,
            number: null,
            numberEnd: null,
            confidence: 1,
            reason: "Title",
          }),
        };
      }
      if (request.system?.startsWith("You name the topics"))
        return {
          text: JSON.stringify({
            courseTitle: "Geometry",
            topics: [
              { index: 0, title: "Areas", summary: "Find an area" },
              { index: 1, title: "Volumes", summary: "Find a volume" },
            ],
          }),
        };
      return llm.complete(request);
    },
  };
  await extractMap(
    client,
    [...documents, { name: "old.txt", pages: ["Other outline"] }],
    emptyMap(),
    { automatic: true, save },
  );
  expect(save.mock.calls[0]![0].syllabus.source).toBe("inferred");
  expect(save.mock.calls[0]![0].files.filter((file) => file.kind === "syllabus")).toHaveLength(2);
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

it("keeps unknown tags out of shares and records the part for re-extraction", async () => {
  const { llm, documents } = geometryCourse();
  const client: LlmClient = {
    async complete(request) {
      const reply = await llm.complete(request);
      const data = JSON.parse(reply.text);
      if (data.parts) data.parts[0].primary = ["unknown"];
      return { text: JSON.stringify(data) };
    },
  };
  const save = vi.fn<(result: ExtractedCourse) => Promise<void>>();
  await extractMap(client, documents, emptyMap(), { save });
  expect(save).toHaveBeenCalledOnce();
  const paper = save.mock.calls[0]![0].papers[0]!;
  expect(paper.unmapped).toEqual(["Q1(a)"]);
  expect(paper.rejectedTags).toEqual([{ partId: "Q1(a)", itemId: "unknown" }]);
  expect(paper.tags[0]).toEqual({ partId: "Q1(a)", primary: [], secondary: [] });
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
