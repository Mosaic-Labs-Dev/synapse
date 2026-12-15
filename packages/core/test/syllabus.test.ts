import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  findSyllabusOnline,
  LlmOutputError,
  NotImplementedError,
  readSyllabus,
} from "../src/index.js";

// Synthetic text only.
const doc = {
  name: "outline.pdf",
  pages: ["Course outline", "1. Supply and demand\n2. Elasticity"],
};
const topic = (id: string) => ({ id, title: id, summary: "", lectures: ["Lecture 1"] });

describe("readSyllabus", () => {
  it("reads topics and marks the syllabus as uploaded", async () => {
    const llm = new FakeLlm([
      JSON.stringify({
        courseTitle: "Micro",
        academicYear: "2026-27",
        examFormat: null,
        topics: [topic("supply-demand"), topic("elasticity")],
      }),
    ]);
    const syllabus = await readSyllabus(llm, doc);
    expect(syllabus.source).toBe("uploaded");
    expect(syllabus.fileName).toBe("outline.pdf");
    expect(syllabus.topics.map((t) => t.id)).toEqual(["supply-demand", "elasticity"]);
    expect(llm.requests[0]!.messages[0]!.content).toContain("--- page 2 ---");
  });

  it("rejects a syllabus with no topics", async () => {
    const empty = JSON.stringify({
      courseTitle: "",
      academicYear: null,
      examFormat: null,
      topics: [],
    });
    await expect(readSyllabus(new FakeLlm([empty, empty]), doc)).rejects.toThrow(LlmOutputError);
  });

  it("rejects duplicate topic IDs", async () => {
    const dup = JSON.stringify({
      courseTitle: "",
      academicYear: null,
      examFormat: null,
      topics: [topic("a"), topic("a")],
    });
    await expect(readSyllabus(new FakeLlm([dup]), doc)).rejects.toThrow(/same ID/);
  });

  it("leaves the online search as a linked stub", async () => {
    await expect(findSyllabusOnline(new FakeLlm(), "Micro")).rejects.toThrow(NotImplementedError);
  });
});
