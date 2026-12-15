import { describe, expect, it } from "vitest";
import {
  clusterItems,
  FakeLlm,
  inferSyllabus,
  loadTunables,
  type Edge,
  type Item,
} from "../src/index.js";

const item = (id: string, subtopic: string): Item => ({ id, label: id, subtopic });
const link = (from: string, to: string): Edge => ({
  from,
  to,
  confidence: 0.95,
  source: "inferred",
});

// Two clear groups: diodes (a, b, c) and amplifiers (x, y, z), joined by one weak link.
const lectures = [
  {
    fileName: "L1.pdf",
    items: [item("a", "diodes"), item("b", "diodes"), item("c", "rectifiers")],
  },
  { fileName: "L2.pdf", items: [item("x", "op-amps"), item("y", "op-amps"), item("z", "gain")] },
];
const edges = [
  link("a", "c"),
  link("b", "c"),
  link("x", "z"),
  link("y", "z"),
  { ...link("c", "x"), confidence: 0.55 },
];

describe("clusterItems", () => {
  it("finds the groups and orders them by course position", () => {
    const groups = clusterItems(lectures, edges, 1);
    expect(groups.map((g) => g.items.map((i) => i.id).sort())).toEqual([
      ["a", "b", "c"],
      ["x", "y", "z"],
    ]);
    expect(groups[0]!.lectures).toEqual(["L1.pdf"]);
  });

  it("is repeatable", () => {
    expect(clusterItems(lectures, edges, 1)).toEqual(clusterItems(lectures, edges, 1));
  });
});

describe("inferSyllabus", () => {
  it("lets the LLM name the topics only, and tags every item", async () => {
    const llm = new FakeLlm([
      JSON.stringify({
        courseTitle: "Electronics",
        topics: [
          { index: 0, title: "Diodes and rectifiers", summary: "s" },
          { index: 1, title: "Amplifiers", summary: "s" },
        ],
      }),
    ]);
    const result = await inferSyllabus(llm, lectures, edges, await loadTunables());
    expect(result.syllabus.source).toBe("inferred");
    expect(result.syllabus.topics.map((t) => t.id)).toEqual([
      "diodes-and-rectifiers",
      "amplifiers",
    ]);
    expect(result.itemTopics).toMatchObject({ a: "diodes-and-rectifiers", z: "amplifiers" });
    expect(llm.requests[0]!.messages[0]!.content).toContain(
      "Group 0 (3 items; subtopics: diodes; rectifiers)",
    );
  });
});
