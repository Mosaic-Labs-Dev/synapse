import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  classifyDocument,
  completeJson,
  FakeLlm,
  findGaps,
  loadTunables,
  LlmOutputError,
  type ClassifiedFile,
} from "../src/index.js";

// Synthetic text only: real course files never go in the repo.
const lecture = {
  name: "Week 2 slides.pdf",
  pages: ["Lecture 2: Supply and demand", "A demand curve slopes down.", "", "More slides"],
};

const reply = (fields: object) =>
  JSON.stringify({
    kind: "lecture",
    title: "Supply and demand",
    description: "lecture slides",
    year: null,
    number: 2,
    numberEnd: null,
    confidence: 0.9,
    reason: "Titled as lecture 2.",
    ...fields,
  });

describe("completeJson", () => {
  const schema = z.object({ ok: z.boolean() });

  it("accepts JSON inside a code fence", async () => {
    const llm = new FakeLlm(['```json\n{"ok": true}\n```']);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual({ ok: true });
  });

  it("retries once, telling the model what was wrong", async () => {
    const llm = new FakeLlm(["not json", '{"ok": false}']);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual({ ok: false });
    expect(llm.requests[1]!.messages.at(-1)!.content).toMatch(/not valid JSON/);
  });

  it("gives up after the retry", async () => {
    const llm = new FakeLlm(['{"ok": "yes"}', '{"ok": "still"}']);
    await expect(completeJson(llm, { messages: [] }, schema)).rejects.toThrow(LlmOutputError);
  });
});

describe("classifyDocument", async () => {
  const tunables = await loadTunables();

  it("reads only the first C46 pages and counts pages with text", async () => {
    const llm = new FakeLlm([reply({})]);
    const result = await classifyDocument(llm, lecture, tunables);
    expect(result).toMatchObject({ fileName: "Week 2 slides.pdf", kind: "lecture", number: 2 });
    expect(result.pageCount).toBe(4);
    expect(result.pagesWithText).toBe(3);
    const sent = llm.requests[0]!.messages[0]!.content;
    expect(sent).toContain("--- page 3 ---");
    expect(sent).not.toContain("More slides");
  });

  it("can hide the file name, so the content alone decides", async () => {
    const llm = new FakeLlm([reply({})]);
    await classifyDocument(llm, lecture, tunables, { hideName: true });
    expect(llm.requests[0]!.messages[0]!.content).not.toContain("Week 2");
  });

  it("rejects a kind outside the list", async () => {
    const llm = new FakeLlm([reply({ kind: "essay" }), reply({ kind: "essay" })]);
    await expect(classifyDocument(llm, lecture, tunables)).rejects.toThrow(LlmOutputError);
  });
});

describe("findGaps", () => {
  const file = (kind: ClassifiedFile["kind"], number: number | null = null): ClassifiedFile => ({
    fileName: `${kind}-${number}`,
    kind,
    number,
    numberEnd: null,
    title: "",
    description: "",
    year: null,
    confidence: 1,
    reason: "",
    pageCount: 1,
    pagesWithText: 1,
  });

  it("flags a missing syllabus, missing past papers and missing lecture numbers", () => {
    const gaps = findGaps([file("lecture", 1), file("lecture", 3), file("supervision", 1)]);
    expect(gaps.map((g) => g.message)).toEqual([
      "No syllabus or course outline was found.",
      "No past papers were found.",
      "Lecture 2 is missing.",
    ]);
  });

  it("counts a double lecture as covering both numbers", () => {
    const gaps = findGaps([
      file("syllabus"),
      file("past-paper"),
      { ...file("lecture", 1), numberEnd: 2 },
      { ...file("lecture", 3), numberEnd: 4 },
    ]);
    expect(gaps).toEqual([]);
  });

  it("flags two files with the same lecture number", () => {
    const gaps = findGaps([
      file("syllabus"),
      file("past-paper"),
      file("lecture", 1),
      file("lecture", 1),
    ]);
    expect(gaps).toEqual([
      { kind: "duplicate-number", message: "More than one lecture is numbered 1." },
    ]);
  });
});

describe("findGaps with mark schemes", () => {
  it("accepts a mark scheme as its own kind", async () => {
    const tunables = await loadTunables();
    const llm = new FakeLlm([reply({ kind: "mark-scheme", year: 2023, number: null })]);
    const result = await classifyDocument(llm, lecture, tunables);
    expect(result).toMatchObject({ kind: "mark-scheme", year: 2023 });
  });
});
