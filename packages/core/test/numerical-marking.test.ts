import { describe, expect, it } from "vitest";
import { markNumerical, type NumericalQuestionSpec, type NumericalRule } from "../src/index.js";

// Rules modelled on the worked cases in docs/research/328-numerical-criteria.md.
const energyRule = {
  source: "IPhO 2025 Q2 C.4: [19, 21] mJ with a unit",
  value: { min: "19", max: "21", includeMin: true, includeMax: true },
  precision: null,
  unit: { kind: "required", symbol: "mJ", conversions: [], acceptSiPrefixes: true },
} satisfies NumericalRule;

function question(...rules: (NumericalRule | undefined)[]): NumericalQuestionSpec {
  const itemIds = rules.map((_, i) => `item${i}`);
  return {
    version: 1,
    format: "free-text",
    answerType: "numerical",
    prompt: "Find the value.",
    itemIds,
    rubric: rules.map((numerical, i) => ({
      itemId: `item${i}`,
      marks: 1,
      criteria: "Value",
      ...(numerical ? { numerical } : {}),
    })),
  };
}

function scores(spec: NumericalQuestionSpec, answer: string | Record<string, string>) {
  const outcome = markNumerical(spec, answer);
  if (outcome.status !== "marked") return outcome.status;
  return outcome.result.parts.map((part) => {
    expect(part.markingConfidence).toBe(1);
    return part.score;
  });
}

describe("markNumerical", () => {
  it("marks against the part's own interval, endpoints included as stated", () => {
    const spec = question(energyRule);
    expect(scores(spec, "19 mJ")).toStrictEqual([1]);
    expect(scores(spec, "21mJ")).toStrictEqual([1]);
    expect(scores(spec, "18.99 mJ")).toStrictEqual([0]);
    expect(scores(spec, "21.0001 mJ")).toStrictEqual([0]);
    const open = { ...energyRule, value: { ...energyRule.value, includeMax: false } };
    expect(scores(question(open), "21 mJ")).toStrictEqual([0]);
  });

  it("accepts an asymmetric interval as written", () => {
    // IPhO 2025 Q2 A.3 shows about 1.6e-6 but accepts [1, 2] × 10⁻⁶.
    const rule = {
      ...energyRule,
      value: { min: "1e-6", max: "2e-6", includeMin: true, includeMax: true },
      unit: { kind: "none" },
    } satisfies NumericalRule;
    const spec = question(rule);
    for (const answer of ["1.0e-6", "1.9 × 10^-6", "2x10⁻⁶", "0.000001"]) {
      expect(scores(spec, answer)).toStrictEqual([1]);
    }
    expect(scores(spec, "2.1e-6")).toStrictEqual([0]);
    expect(scores(spec, "0.9 × 10^(-6)")).toStrictEqual([0]);
  });

  it("converts SI prefixes exactly and declared units by their factor", () => {
    const spec = question(energyRule);
    expect(scores(spec, "0.019 J")).toStrictEqual([1]);
    expect(scores(spec, "0.01899 J")).toStrictEqual([0]);
    expect(scores(spec, "20000 μJ")).toStrictEqual([1]);
    expect(scores(spec, "20000 µJ")).toStrictEqual([1]); // micro sign
    expect(scores(spec, "2e-5 kJ")).toStrictEqual([1]);

    const area = {
      ...energyRule,
      value: { equals: "9" },
      unit: { kind: "required", symbol: "m^2", conversions: [], acceptSiPrefixes: true },
    } satisfies NumericalRule;
    expect(scores(question(area), "9 m²")).toStrictEqual([1]);
    expect(scores(question(area), "90000 cm^2")).toStrictEqual([1]);
    expect(scores(question(area), "900 cm^2")).toStrictEqual([0]);

    const length = {
      ...energyRule,
      value: { min: "0.3", max: "0.31", includeMin: true, includeMax: true },
      unit: {
        kind: "optional",
        symbol: "m",
        conversions: [{ symbol: "ft", factor: "0.3048" }],
        acceptSiPrefixes: false,
      },
    } satisfies NumericalRule;
    expect(scores(question(length), "1 ft")).toStrictEqual([1]);
    expect(scores(question(length), "0.305")).toStrictEqual([1]);
  });

  it("does not convert a unit the rule leaves out", () => {
    const noPrefixes = { ...energyRule, unit: { ...energyRule.unit, acceptSiPrefixes: false } };
    expect(markNumerical(question(noPrefixes), "0.02 J")).toMatchObject({
      status: "not-auto-markable",
    });
    expect(scores(question(energyRule), "20 mN")).toBe("not-auto-markable");
    const bare = { ...energyRule, unit: { kind: "none" } } satisfies NumericalRule;
    expect(scores(question(bare), "20 mJ")).toBe("not-auto-markable");
  });

  it("separates a required unit from an optional one", () => {
    expect(markNumerical(question(energyRule), "20")).toStrictEqual({
      status: "marked",
      result: {
        parts: [
          {
            itemId: "item0",
            score: 0,
            markingConfidence: 1,
            feedback: "Incorrect: a unit is required.",
            retrieval: "unknown",
          },
        ],
      },
    });
    const optional = { ...energyRule, unit: { ...energyRule.unit, kind: "optional" } } as const;
    expect(scores(question(optional), "20")).toStrictEqual([1]);
  });

  it("handles an interval around zero, where a relative allowance would collapse", () => {
    // Values that round to 0.00 at two decimal places form (-0.005, 0.005).
    const zero = {
      ...energyRule,
      value: { min: "-0.005", max: "0.005", includeMin: false, includeMax: false },
      unit: { kind: "none" },
    } satisfies NumericalRule;
    const spec = question(zero);
    for (const answer of ["0", "-0.004", "0.0049", "+0.000"]) {
      expect(scores(spec, answer)).toStrictEqual([1]);
    }
    expect(scores(spec, "0.005")).toStrictEqual([0]);
    expect(scores(spec, "−0.005")).toStrictEqual([0]);
    expect(scores(question({ ...zero, value: { equals: "0" } }), "0.000")).toStrictEqual([1]);
  });

  it("checks written precision separately from the value", () => {
    // GATE 2024 DA Q65: three decimal places, key 0.062 to 0.063.
    const rule = {
      ...energyRule,
      value: { min: "0.062", max: "0.063", includeMin: true, includeMax: true },
      precision: { kind: "decimal-places", digits: 3, form: "exact" },
      unit: { kind: "none" },
    } satisfies NumericalRule;
    const spec = question(rule);
    expect(scores(spec, "0.063")).toStrictEqual([1]);
    expect(scores(spec, "0.0625")).toStrictEqual([0]);
    expect(scores(spec, "0.06")).toStrictEqual([0]);
    expect(scores(spec, "6.3e-2")).toStrictEqual([1]);
    expect(scores(spec, "6.30e-2")).toStrictEqual([0]); // 0.0630 has four places

    const minimum = { ...rule, precision: { ...rule.precision, form: "minimum" } } as const;
    expect(scores(question(minimum), "0.0625")).toStrictEqual([1]);
  });

  it("reads significant figures and withholds an ambiguous count", () => {
    const rule = {
      ...energyRule,
      value: { min: "1100", max: "1300", includeMin: true, includeMax: true },
      precision: { kind: "significant-figures", digits: 3, form: "exact" },
      unit: { kind: "none" },
    } satisfies NumericalRule;
    const spec = question(rule);
    expect(scores(spec, "1.20e3")).toStrictEqual([1]);
    expect(scores(spec, "1.2e3")).toStrictEqual([0]);
    expect(scores(spec, "1210")).toBe("not-auto-markable"); // three or four
    expect(scores(spec, "1200")).toBe("not-auto-markable"); // two, three or four
    expect(scores(spec, "1200.")).toStrictEqual([0]);
    expect(scores(spec, "1234")).toStrictEqual([0]);
    const zero = { ...rule, value: { equals: "0" } };
    expect(scores(question(zero), "0.00")).toBe("not-auto-markable");
  });

  it("reads precision in the rule's unit after a prefix conversion", () => {
    const rule = {
      ...energyRule,
      precision: { kind: "decimal-places", digits: 1, form: "exact" },
    } satisfies NumericalRule;
    expect(scores(question(rule), "0.0200 J")).toStrictEqual([1]);
    expect(scores(question(rule), "0.020 J")).toStrictEqual([0]);
    const feet = {
      ...rule,
      unit: { ...rule.unit, conversions: [{ symbol: "ft", factor: "0.3048" }] },
    } satisfies NumericalRule;
    expect(scores(question(feet), "1.0 ft")).toBe("not-auto-markable");
  });

  it("withholds the whole result when any part lacks a rule", () => {
    const outcome = markNumerical(question(energyRule, undefined), "20 mJ");
    expect(outcome).toStrictEqual({
      status: "not-auto-markable",
      reason: "No numerical rule for: item1",
    });
    expect(outcome).not.toHaveProperty("result");
  });

  it("marks several parts from per-item answers", () => {
    const bare = { ...energyRule, unit: { kind: "none" } } satisfies NumericalRule;
    const spec = question(energyRule, bare);
    expect(scores(spec, { item0: "20 mJ", item1: "25" })).toStrictEqual([1, 0]);
    expect(scores(spec, { item0: "20 mJ", item1: "?" })).toBe("not-auto-markable");
    expect(() => markNumerical(spec, { item0: "20 mJ" })).toThrow(/every item/);
    expect(() => markNumerical(spec, { item0: "20 mJ", item1: " " })).toThrow(/non-blank/);
  });

  it("withholds answers it cannot read as one number", () => {
    const spec = question({ ...energyRule, unit: { kind: "none" } });
    for (const answer of ["about twenty", "20,5", "1,000", "twenty"]) {
      expect(scores(spec, answer)).toBe("not-auto-markable");
    }
  });

  it("rejects a question that is not numerical", () => {
    const text = { ...question(energyRule), answerType: "text" };
    expect(() => markNumerical(text as unknown as NumericalQuestionSpec, "20 mJ")).toThrow();
  });
});
