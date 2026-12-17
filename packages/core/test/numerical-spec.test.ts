import { describe, expect, it } from "vitest";
import {
  containsMarkingField,
  hasNumericalRules,
  NumericalQuestionSpec,
  NumericalRule,
  Question,
  QuestionSpec,
  questionForChat,
} from "../src/index.js";
import { compareDecimal, parseDecimal } from "../src/queue/numerical.js";

// The interval and unit line follow IPhO 2025 Q2 C.4, as summarised in
// docs/research/328-numerical-criteria.md.
const energyRule = {
  source: "Worked example: [19, 21] mJ with a unit, as in IPhO 2025 Q2 C.4",
  value: { min: "19", max: "21", includeMin: true, includeMax: true },
  precision: null,
  unit: { kind: "required", symbol: "mJ", conversions: [], acceptSiPrefixes: true },
} satisfies NumericalRule;

const energy = {
  version: 1,
  format: "free-text",
  answerType: "numerical",
  prompt: "Find the energy stored. Give a unit.",
  itemIds: ["energy"],
  rubric: [{ itemId: "energy", marks: 1, criteria: "Value and unit", numerical: energyRule }],
} satisfies NumericalQuestionSpec;

describe("numerical QuestionSpec", () => {
  it("keeps each part's rule and shows only the prompt", () => {
    expect(NumericalQuestionSpec.parse(energy)).toStrictEqual(energy);
    const record = { id: "q", createdAt: "2026-12-16T00:00:00Z", difficulty: null, ...energy };
    expect(Question.parse(record)).toStrictEqual(record);
    expect(questionForChat(energy)).toStrictEqual({
      format: "free-text",
      prompt: energy.prompt,
    });
  });

  it("allows a part without a rule but then withholds code marking", () => {
    const area = { itemId: "area", marks: 2, criteria: "Multiply the sides" };
    const partial = {
      ...energy,
      itemIds: ["energy", "area"],
      rubric: [...energy.rubric, area],
    } satisfies NumericalQuestionSpec;
    expect(NumericalQuestionSpec.parse(partial)).toStrictEqual(partial);
    expect(hasNumericalRules(partial)).toBe(false);
    expect(hasNumericalRules({ ...energy, rubric: [{ ...area, itemId: "energy" }] })).toBe(false);
    expect(hasNumericalRules(energy)).toBe(true);
  });

  it("accepts an interval around zero, an exact target and an optional unit", () => {
    const rule = {
      ...energyRule,
      value: { min: "-0.005", max: "0.005", includeMin: false, includeMax: false },
      precision: { kind: "decimal-places", digits: 2, form: "exact" },
      unit: {
        kind: "optional",
        symbol: "m",
        conversions: [{ symbol: "ft", factor: "0.3048" }],
        acceptSiPrefixes: false,
      },
    };
    const exact = { ...energyRule, value: { equals: "55" }, unit: { kind: "none" } };
    for (const numerical of [rule, exact]) {
      const spec = { ...energy, rubric: [{ ...energy.rubric[0], numerical }] };
      expect(NumericalQuestionSpec.parse(spec)).toStrictEqual(spec);
    }
  });

  it.each([
    ["no source", { ...energyRule, source: " " }],
    ["a number instead of a decimal string", { ...energyRule, value: { equals: 19 } }],
    ["a malformed decimal", { ...energyRule, value: { equals: "1.2.3" } }],
    ["an empty interval", { ...energyRule, value: { ...energyRule.value, min: "21", max: "19" } }],
    [
      "a half-open point",
      { ...energyRule, value: { min: "1", max: "1", includeMin: true, includeMax: false } },
    ],
    ["unstated endpoints", { ...energyRule, value: { min: "19", max: "21" } }],
    ["no precision field", { ...energyRule, precision: undefined }],
    [
      "zero significant figures",
      { ...energyRule, precision: { kind: "significant-figures", digits: 0, form: "exact" } },
    ],
    [
      "unstated prefix policy",
      { ...energyRule, unit: { kind: "required", symbol: "mJ", conversions: [] } },
    ],
    [
      "a non-positive conversion",
      { ...energyRule, unit: { ...energyRule.unit, conversions: [{ symbol: "J", factor: "0" }] } },
    ],
    [
      "a duplicate unit",
      { ...energyRule, unit: { ...energyRule.unit, conversions: [{ symbol: "mJ", factor: "1" }] } },
    ],
    ["a global tolerance", { ...energyRule, tolerance: "0.01" }],
  ])("rejects a rule with %s", (_, numerical) => {
    const spec = { ...energy, rubric: [{ ...energy.rubric[0], numerical }] };
    expect(NumericalQuestionSpec.safeParse(spec).success).toBe(false);
  });

  it("allows a rule only on numerical questions", () => {
    // The chat tools and SQLite stores validate with QuestionSpec, which takes numerical specs (#750).
    expect(QuestionSpec.safeParse(energy).success).toBe(true);
    expect(QuestionSpec.safeParse({ ...energy, answerType: "text" }).success).toBe(false);
    expect(
      QuestionSpec.safeParse({ ...energy, answerType: "expression", expectedLatex: "20" }).success,
    ).toBe(false);
    const record = { id: "q", createdAt: "2026-12-16T00:00:00Z", difficulty: null };
    expect(Question.safeParse({ ...record, ...energy, answerType: "text" }).success).toBe(false);
    expect(NumericalQuestionSpec.safeParse({ ...energy, version: undefined }).success).toBe(false);
    expect(
      NumericalQuestionSpec.safeParse({ ...energy, options: ["19 mJ", "20 mJ"], correctOption: 1 })
        .success,
    ).toBe(false);
  });

  it("treats a numerical rule as answer-key text in a displayed prompt", () => {
    expect(containsMarkingField('{"numerical": {"value": {"equals": "19"}}}')).toBe(true);
    expect(containsMarkingField("Give a numerical answer: how many?")).toBe(false);
  });
});

describe("exact decimals", () => {
  it("parses and compares without binary rounding", () => {
    const value = (text: string) => parseDecimal(text)!;
    expect(compareDecimal(value("0.1e1"), value("1"))).toBe(0);
    expect(compareDecimal(value("19.000"), value("19"))).toBe(0);
    expect(compareDecimal(value("-0.0050"), value("-0.005"))).toBe(0);
    expect(compareDecimal(value("1.6e-6"), value("0.0000016"))).toBe(0);
    expect(compareDecimal(value("18.99"), value("19"))).toBe(-1);
    expect(compareDecimal(value(".5"), value("0.49999999999999999999"))).toBe(1);
    expect(parseDecimal(".")).toBeNull();
    expect(parseDecimal("1e")).toBeNull();
  });
});
