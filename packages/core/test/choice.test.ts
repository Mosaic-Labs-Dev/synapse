import { describe, expect, it } from "vitest";
import { markChoice, QuestionSpec } from "../src/index.js";

const area = { itemId: "area", criteria: "Multiply the side lengths", marks: 2 };
const choice = {
  version: 1,
  format: "multiple-choice",
  answerType: "single-choice",
  prompt: "What is the area of a square of side 3 m?",
  itemIds: ["area"],
  rubric: [area],
  options: ["3 m²", "6 m²", "9 m²"],
  correctOption: 2,
} satisfies QuestionSpec;

describe("markChoice", () => {
  it.each([
    [2, 1, "Correct."],
    [0, 0, "Incorrect."],
    [1, 0, "Incorrect."],
  ] as const)("scores option %i as a fraction of the item's marks", (selected, score, feedback) => {
    expect(markChoice(choice, selected)).toStrictEqual({
      parts: [{ itemId: "area", score, markingConfidence: 1, feedback }],
    });
  });

  it("uses the supplied key and item ID even when the first option is correct", () => {
    const first = {
      ...choice,
      options: ["9 m²", "3 m²"],
      correctOption: 0,
      itemIds: ["square"],
      rubric: [{ ...area, itemId: "square" }],
    };
    expect(markChoice(first, 0).parts).toStrictEqual([
      { itemId: "square", score: 1, markingConfidence: 1, feedback: "Correct." },
    ]);
    expect(markChoice(first, 1).parts[0]?.score).toBe(0);
  });

  it.each([-1, 0.5, choice.options.length, NaN, Infinity, "2", null, undefined])(
    "refuses selection %s without scoring it as wrong",
    (selected) => {
      expect(() => markChoice(choice, selected as number)).toThrow(RangeError);
    },
  );

  it.each([
    { correctOption: -1 },
    { correctOption: 0.5 },
    { correctOption: choice.options.length },
    { options: ["9 m²", "6 m²", "9 m²"] },
    { rubric: [{ ...area, itemId: "length" }] },
    { rubric: [] },
  ])("checks the question before marking %o", (change) => {
    expect(() => markChoice({ ...choice, ...change }, 0)).toThrow();
  });

  it("refuses a valid free-text spec", () => {
    const written: QuestionSpec = {
      version: 1,
      format: "free-text",
      answerType: "text",
      prompt: choice.prompt,
      itemIds: choice.itemIds,
      rubric: choice.rubric,
    };
    expect(() => markChoice(written, 0)).toThrow(/multiple-choice/);
  });

  it("refuses both outcomes when a single key cannot assign credit by item", () => {
    const unit = { itemId: "unit", criteria: "Give square metres", marks: 1 };
    const multiple = QuestionSpec.parse({
      ...choice,
      prompt: "What is the area of a square of side 3 m? Include the unit.",
      options: ["3 m", "6 m²", "9 m²"],
      itemIds: ["area", "unit"],
      rubric: [unit, area],
    });
    expect(() => markChoice(multiple, 1)).toThrow(/exactly one tested item/);
    expect(() => markChoice(multiple, 2)).toThrow(/exactly one tested item/);
  });
});

describe("markChoice misconceptions (ADR-0042)", () => {
  const labelled = {
    ...choice,
    misconceptions: ["Gave the side length", "Doubled the side", null],
  } satisfies QuestionSpec;

  it("records the misconception of a labelled distractor", () => {
    expect(markChoice(labelled, 1).parts).toStrictEqual([
      {
        itemId: "area",
        score: 0,
        markingConfidence: 1,
        feedback: "Incorrect.",
        misconception: "Doubled the side",
      },
    ]);
  });

  it("records none for the correct option or an unlabelled distractor", () => {
    expect(markChoice(labelled, 2).parts[0]).not.toHaveProperty("misconception");
    const partial = { ...labelled, misconceptions: ["Gave the side length", null, null] };
    expect(markChoice(partial, 1).parts[0]).not.toHaveProperty("misconception");
    expect(markChoice(choice, 0).parts[0]).not.toHaveProperty("misconception");
  });

  it.each([
    { misconceptions: ["Gave the side length", "Doubled the side", "Squared the side"] },
    { misconceptions: ["Gave the side length", null] },
    { misconceptions: ["Gave the side length", "  ", null] },
  ])("rejects invalid labels %o", (change) => {
    expect(QuestionSpec.safeParse({ ...labelled, ...change }).success).toBe(false);
  });

  it("rejects misconceptions on a free-text question", () => {
    const { options: _o, correctOption: _c, ...rest } = labelled;
    const written = { ...rest, format: "free-text", answerType: "text" };
    expect(QuestionSpec.safeParse(written).success).toBe(false);
  });

  it("keeps an unlabelled question valid", () => {
    expect(QuestionSpec.parse(choice)).toStrictEqual(choice);
  });
});
