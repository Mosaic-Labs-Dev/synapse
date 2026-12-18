import { describe, expect, it } from "vitest";
import {
  CLASSIFY_SYSTEM,
  checkLinks,
  classifyDocument,
  extractLectureItems,
  FakeLlm,
  FootprintLog,
  LECTURE_ITEMS_SYSTEM,
  LINKS_SYSTEM,
  loadTunables,
  MERGE_SYSTEM,
  mergeLectureItems,
  PAPER_STRUCTURE_SYSTEM,
  PAPER_TAG_SYSTEM,
  proposeLinks,
  readPastPaper,
  readSyllabus,
  requestFootprint,
  SYLLABUS_SYSTEM,
  completeJson,
} from "../src/index.js";
import { z } from "zod";
import { geometryCourse } from "./fixtures/geometry/course.js";

const tiny = { data: "AA==", mediaType: "image/png" as const };

describe("requestFootprint", () => {
  it("counts no system prompt as zero characters", () => {
    expect(requestFootprint({ messages: [{ role: "user", content: "abc" }] })).toEqual({
      systemChars: 0,
      messageChars: 3,
      images: 0,
    });
  });

  it("adds every message, including earlier turns", () => {
    const request = {
      system: "sys",
      messages: [
        { role: "user" as const, content: "ab" },
        { role: "assistant" as const, content: "cde" },
        { role: "user" as const, content: "" },
      ],
    };
    expect(requestFootprint(request)).toEqual({ systemChars: 3, messageChars: 5, images: 0 });
  });

  it("counts images separately from characters", () => {
    const request = { messages: [{ role: "user" as const, content: "x", images: [tiny, tiny] }] };
    expect(requestFootprint(request)).toEqual({ systemChars: 0, messageChars: 1, images: 2 });
  });
});

describe("FootprintLog", () => {
  it("passes replies through and records reply size and usage", async () => {
    const log = new FootprintLog();
    const reply = { text: "four", usage: { inputTokens: 2, outputTokens: 1 } };
    const llm = log.forStep("step", new FakeLlm([reply]));
    expect(await llm.complete({ messages: [{ role: "user", content: "hi" }] })).toEqual(reply);
    expect(log.entries).toEqual([
      {
        step: "step",
        systemChars: 0,
        messageChars: 2,
        images: 0,
        replyChars: 4,
        usage: reply.usage,
      },
    ]);
  });

  it("keeps a failed call in the count and rethrows", async () => {
    const log = new FootprintLog();
    const llm = log.forStep("step", new FakeLlm([]));
    await expect(llm.complete({ messages: [{ role: "user", content: "hi" }] })).rejects.toThrow(
      "no replies left",
    );
    expect(log.bySteps()).toEqual([
      {
        step: "step",
        calls: 1,
        failed: 1,
        systemChars: 0,
        messageChars: 2,
        images: 0,
        replyChars: 0,
      },
    ]);
  });

  it("counts a JSON correction as a second call with the longer conversation", async () => {
    const log = new FootprintLog();
    const llm = log.forStep("json", new FakeLlm(["not json", '{"a":1}']));
    await completeJson(
      llm,
      { system: "s", messages: [{ role: "user", content: "give a" }] },
      z.object({ a: z.number() }),
    );
    const [first, second] = log.entries;
    expect(log.bySteps()[0]).toMatchObject({ calls: 2, failed: 0 });
    expect(second!.messageChars).toBeGreaterThan(first!.messageChars);
  });

  it("keeps the wrapped client's image support", () => {
    const log = new FootprintLog();
    expect(log.forStep("a", new FakeLlm([], { supportsImages: true })).supportsImages).toBe(true);
    expect(log.forStep("b", new FakeLlm([])).supportsImages).toBe(false);
  });

  it("reports an empty log as no steps", () => {
    expect(new FootprintLog().bySteps()).toEqual([]);
  });
});

// The geometry replay is a miniature, so its message sizes say nothing about a
// real course. What it does show is how many calls each step makes and that each
// call carries its step's full system prompt: the fixed part of C65.
it("measures calls and system prompt size per extraction step on the geometry replay", async () => {
  const { documents, files, llm } = geometryCourse();
  const tunables = await loadTunables();
  const log = new FootprintLog();
  const step = (name: string) => log.forStep(name, llm);

  const classified = [];
  for (const doc of documents)
    classified.push(await classifyDocument(step("classify"), doc, tunables));
  const syllabus = await readSyllabus(step("syllabus"), files.outline);
  const lectures = [];
  for (const doc of [files.first, files.second])
    lectures.push(await extractLectureItems(step("items"), doc, syllabus.topics));
  const merged = await mergeLectureItems(step("merge"), null, lectures, tunables);
  checkLinks(merged.lectures, await proposeLinks(step("links"), merged.lectures));
  const items = merged.lectures.flatMap((lecture) => lecture.items);
  await readPastPaper(step("paper"), files.paper, classified[1]!.year, items);

  const steps = log.bySteps();
  expect(steps.map(({ step, calls, failed }) => ({ step, calls, failed }))).toEqual([
    { step: "classify", calls: 4, failed: 0 },
    { step: "syllabus", calls: 1, failed: 0 },
    { step: "items", calls: 2, failed: 0 },
    { step: "merge", calls: 1, failed: 0 },
    { step: "links", calls: 2, failed: 0 },
    { step: "paper", calls: 2, failed: 0 },
  ]);
  const systemPerCall = Object.fromEntries(
    log.entries.map((entry) => [entry.step, entry.systemChars]),
  );
  expect(systemPerCall.classify).toBe(CLASSIFY_SYSTEM.length);
  expect(systemPerCall.syllabus).toBe(SYLLABUS_SYSTEM.length);
  expect(systemPerCall.items).toBe(LECTURE_ITEMS_SYSTEM.length);
  expect(systemPerCall.merge).toBe(MERGE_SYSTEM.length);
  expect(systemPerCall.links).toBe(LINKS_SYSTEM.length);
  const paperSystems = log.entries.filter((e) => e.step === "paper").map((e) => e.systemChars);
  expect(paperSystems).toEqual([PAPER_STRUCTURE_SYSTEM.length, PAPER_TAG_SYSTEM.length]);
});
