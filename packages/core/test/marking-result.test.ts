import { describe, expect, it } from "vitest";
import { completeJson, FakeLlm, markingResultSchema, type MarkingResult } from "../src/index.js";

const units = { itemId: "units", marks: 1, criteria: "Give the SI unit" };
const working = { itemId: "working", marks: 4, criteria: "Show the calculation" };
const question = { itemIds: ["units", "working"], rubric: [working, units] };
const unitMark = {
  itemId: "units",
  score: 0,
  markingConfidence: 1,
  feedback: "Resistance is measured in ohms.",
  misconception: "Confuses resistance with current",
};
const workingMark = {
  itemId: "working",
  score: 0.75,
  markingConfidence: 0.8,
  feedback: "The formula is right. Check the division.",
};
const mixed: MarkingResult = { parts: [unitMark, workingMark] };
const schema = markingResultSchema(question);

describe("markingResultSchema", () => {
  it("preserves partial credit, feedback and misconceptions by item in any order", () => {
    expect(schema.parse(mixed)).toStrictEqual(mixed);
  });

  it("keeps a full score separate from zero marking confidence", () => {
    const single = markingResultSchema({ itemIds: ["units"], rubric: [units] });
    const result = {
      parts: [{ itemId: "units", score: 1, markingConfidence: 0, feedback: "Correct unit." }],
    };
    expect(single.parse(result)).toStrictEqual(result);
  });

  it("accepts short programmatic feedback for correct and incorrect parts", () => {
    const result = {
      parts: [
        { itemId: "units", score: 1, markingConfidence: 1, feedback: "Correct." },
        { itemId: "working", score: 0, markingConfidence: 1, feedback: "Outside tolerance." },
      ],
    };
    expect(schema.parse(result)).toStrictEqual(result);
  });

  it.each([
    ["empty", []],
    ["missing", [workingMark]],
    ["duplicate", [unitMark, unitMark]],
    ["substituted", [unitMark, { ...workingMark, itemId: "other" }]],
    ["extra", [...mixed.parts, { ...workingMark, itemId: "other" }]],
  ] as const)("rejects %s parts", (_, parts) => {
    expect(schema.safeParse({ parts }).success).toBe(false);
  });

  it.each(["score", "markingConfidence"])("requires a finite fraction for %s", (key) => {
    for (const value of [-0.01, 1.01, NaN, Infinity, "1", null, undefined]) {
      const parts = [unitMark, { ...workingMark, [key]: value }];
      expect(schema.safeParse({ parts }).success).toBe(false);
    }
  });

  it.each([
    { feedback: "  " },
    { feedback: undefined },
    { feedback: null },
    { misconception: "" },
    { misconception: "  " },
    { misconception: false },
    { missconception: "A misspelled field would lose the diagnosis" },
  ])("rejects malformed or unrecognised text fields %o", (change) => {
    expect(schema.safeParse({ parts: [unitMark, { ...workingMark, ...change }] }).success).toBe(
      false,
    );
  });

  it.each([
    { itemIds: [], rubric: [] },
    { itemIds: ["units", "units"], rubric: [units] },
    { itemIds: [" "], rubric: [{ ...units, itemId: " " }] },
    { ...question, rubric: [] },
    { ...question, rubric: [units] },
    { ...question, rubric: [units, units] },
    { ...question, rubric: [units, { ...working, itemId: "other" }] },
  ])("refuses an ambiguous or incomplete question before marking %o", (invalid) => {
    expect(() => markingResultSchema(invalid)).toThrow();
  });

  it("drops a null misconception without retrying or losing another item's diagnosis", async () => {
    const reply = { parts: [unitMark, { ...workingMark, misconception: null }] };
    const llm = new FakeLlm([JSON.stringify(reply)]);
    const result: MarkingResult = await completeJson(llm, { messages: [] }, schema);
    expect(llm.requests).toHaveLength(1);
    expect(result).toStrictEqual(mixed);
    expect(result.parts[1]).not.toHaveProperty("misconception");
  });

  it("lets completeJson retry a duplicate item and validate the corrected reply", async () => {
    const llm = new FakeLlm([
      JSON.stringify({ parts: [unitMark, unitMark] }),
      JSON.stringify(mixed),
    ]);
    const request = { messages: [{ role: "user" as const, content: "Mark each rubric item." }] };
    const result: MarkingResult = await completeJson(llm, request, schema);
    expect(result).toStrictEqual(mixed);
    expect(llm.requests[1]?.messages.at(-1)?.content).toContain("one mark per rubric item");
  });
});
