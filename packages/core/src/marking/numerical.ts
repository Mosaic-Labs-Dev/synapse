// Mark a numerical answer in code against each rubric part's rule (ADR-0099, C71).
// Code awards a mark only when every part has a rule and every check is decided.
// Anything else goes to the model marker with no score, not even zero.

import {
  compareDecimal,
  hasNumericalRules,
  multiplyDecimal,
  parseDecimal,
  type Decimal,
  type NumericalRule,
} from "../queue/numerical.js";
import { NumericalQuestionSpec } from "../queue/types.js";
import { markingResultSchema, type MarkingResult } from "./result.js";

export type NumericalMarkingOutcome =
  { status: "marked"; result: MarkingResult } | { status: "not-auto-markable"; reason: string };

/** A number as the learner wrote it, kept apart from its value so precision can be read. */
type Written = {
  value: Decimal;
  /** Digits after the point in the mantissa, less the power of ten. */
  decimalPlaces: number;
  /** Fewest and most significant figures the writing allows; null for zero. */
  significantFigures: { min: number; max: number } | null;
  unit: string;
};

// SI prefixes and their powers of ten. They are exact by definition: SI Brochure,
// 9th edition, Table 7 (https://www.bipm.org/en/publications/si-brochure), with
// ronna, quetta, ronto and quecto added by CGPM 2022 Resolution 3 (parameter A34).
const SI_PREFIXES: Record<string, number> = {
  q: -30, r: -27, y: -24, z: -21, a: -18, f: -15, p: -12, n: -9, μ: -6, m: -3, c: -2, d: -1,
  da: 1, h: 2, k: 3, M: 6, G: 9, T: 12, P: 15, E: 18, Z: 21, Y: 24, R: 27, Q: 30,
}; // prettier-ignore

const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const NUMBER =
  /^([+-]?)(\d*)(?:\.(\d*))?(?:\s*(?:[eE]([+-]?\d+)|[×xX*·]\s*10\s*(?:\^\s*\(?\s*([+-]?\d+)\s*\)?|\*\*\s*([+-]?\d+)|(⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+))))?/;

/** Compare unit spellings: compatibility forms, spacing and products made uniform. */
function normalUnit(unit: string): string {
  return unit
    .normalize("NFKC") // m² → m2, µ (micro sign) → μ, Ω (ohm sign) → Ω
    .replace(/\u2212/g, "-")
    .replace(/\^/g, "")
    .trim()
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*[·⋅*]\s*|\s+/g, "·");
}

function readAnswer(answer: string): Written | null {
  const text = answer.trim().replace(/[\u2212\u2012\u2013]/g, "-");
  // A comma could be a decimal comma or a thousands separator.
  if (text.includes(",")) return null;
  const match = NUMBER.exec(text);
  if (!match) return null;
  const [whole, sign, intDigits = "", fracDigits = "", e1, e2, e3, e4] = match;
  if (intDigits === "" && fracDigits === "") return null;
  const hasPoint = whole.includes(".");
  const power = Number(
    e1 ??
      e2 ??
      e3 ??
      (e4
        ? e4.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (d) => String(SUPERSCRIPT.indexOf(d))).replace("⁻", "-")
        : "0"),
  );
  const digits = `${intDigits}${fracDigits}`;
  const coefficient = BigInt(digits || "0");
  const significant = digits.replace(/^0+/, "");
  let significantFigures: Written["significantFigures"] = null;
  if (significant !== "") {
    const trailing = significant.length - significant.replace(/0+$/, "").length;
    // Without a point, trailing zeros of an integer may or may not be significant.
    significantFigures = hasPoint
      ? { min: significant.length, max: significant.length }
      : { min: significant.length - trailing, max: significant.length };
  }
  return {
    value: {
      coefficient: sign === "-" ? -coefficient : coefficient,
      exponent: power - fracDigits.length,
    },
    decimalPlaces: fracDigits.length - power,
    significantFigures,
    unit: text.slice(whole.length).trim(),
  };
}

/** The power of ten a factor equals, or null if it is not one. */
function powerOfTen(factor: Decimal): number | null {
  let { coefficient, exponent } = factor;
  while (coefficient !== 0n && coefficient % 10n === 0n) {
    coefficient /= 10n;
    exponent += 1;
  }
  return coefficient === 1n ? exponent : null;
}

const decimal = (text: string): Decimal => parseDecimal(text)!;

/** Every way to read a unit as an optional SI prefix and a base unit. */
function prefixed(unit: string): { exponent: number; base: string }[] {
  const readings = [{ exponent: 0, base: unit }];
  for (const [prefix, exponent] of Object.entries(SI_PREFIXES)) {
    if (unit.length > prefix.length && unit.startsWith(prefix)) {
      readings.push({ exponent, base: unit.slice(prefix.length) });
    }
  }
  return readings;
}

type Factor = { factor: Decimal } | { unresolved: string } | { missing: true };

/** The exact factor from the written unit to the rule's unit. */
function unitFactor(written: string, unit: NumericalRule["unit"]): Factor {
  if (unit.kind === "none") {
    return written === ""
      ? { factor: decimal("1") }
      : { unresolved: "The answer has a unit but the rule expects a bare number" };
  }
  if (written === "")
    return unit.kind === "required" ? { missing: true } : { factor: decimal("1") };

  const given = normalUnit(written);
  const symbol = normalUnit(unit.symbol);
  if (given === symbol) return { factor: decimal("1") };
  const conversion = unit.conversions.find((c) => normalUnit(c.symbol) === given);
  if (conversion) return { factor: decimal(conversion.factor) };
  if (unit.acceptSiPrefixes) {
    // Match both spellings to a shared base, such as J in mJ and kJ. A prefix on a
    // single unit with a power, such as cm2, is raised to that power.
    const factors = new Set<number>();
    for (const ours of prefixed(symbol)) {
      for (const theirs of prefixed(given)) {
        if (ours.base !== theirs.base) continue;
        const power = /^[^\d·/-]+(-?\d+)$/.exec(ours.base);
        factors.add((theirs.exponent - ours.exponent) * Number(power ? power[1] : 1));
      }
    }
    if (factors.size > 1) return { unresolved: `The unit "${written}" is ambiguous` };
    for (const exponent of factors) return { factor: { coefficient: 1n, exponent } };
  }
  return { unresolved: `The rule does not cover the unit "${written}"` };
}

type PartCheck = { score: 0 | 1; feedback: string } | { unresolved: string };

function checkPart(answer: string, rule: NumericalRule): PartCheck {
  const written = readAnswer(answer);
  if (!written) return { unresolved: "Could not read a single number from the answer" };

  const unit = unitFactor(written.unit, rule.unit);
  if ("unresolved" in unit) return unit;
  if ("missing" in unit) return { score: 0, feedback: "Incorrect: a unit is required." };

  const failures: string[] = [];
  const value = multiplyDecimal(written.value, unit.factor);
  const accepted = rule.value;
  if ("equals" in accepted) {
    if (compareDecimal(value, decimal(accepted.equals)) !== 0) failures.push("the value is wrong");
  } else {
    const low = compareDecimal(value, decimal(accepted.min));
    const high = compareDecimal(value, decimal(accepted.max));
    const inside =
      (low > 0 || (low === 0 && accepted.includeMin)) &&
      (high < 0 || (high === 0 && accepted.includeMax));
    if (!inside) failures.push("the value is outside the accepted range");
  }

  if (rule.precision) {
    const { kind, digits, form } = rule.precision;
    // Precision is read in the rule's unit. Only a power-of-ten factor keeps the digits.
    const shift = powerOfTen(unit.factor);
    if (shift === null) return { unresolved: "Precision cannot be read after this conversion" };
    let range: { min: number; max: number };
    if (kind === "decimal-places") {
      const places = written.decimalPlaces - shift;
      range = { min: places, max: places };
    } else {
      if (!written.significantFigures) {
        return { unresolved: "Significant figures are not defined for zero" };
      }
      range = written.significantFigures;
    }
    const below = range.max < digits;
    const meets =
      form === "exact" ? range.min === digits && range.max === digits : range.min >= digits;
    // An integer such as 1200 can be read with two, three or four significant figures.
    if (!meets && !below && (form === "minimum" || range.min <= digits)) {
      return { unresolved: "The written significant figures are ambiguous" };
    }
    if (!meets) failures.push("it is not written to the required precision");
  }

  return failures.length === 0
    ? { score: 1, feedback: "Correct." }
    : { score: 0, feedback: `Incorrect: ${failures.join("; ")}.` };
}

/**
 * Mark a numerical question in code. `answer` is one string for every part, or
 * one string per item ID. Returns `not-auto-markable` when a part has no rule or
 * any check cannot be decided; the caller then uses the model marker (C71).
 */
export function markNumerical(
  question: NumericalQuestionSpec,
  answer: string | Readonly<Record<string, string>>,
): NumericalMarkingOutcome {
  const spec = NumericalQuestionSpec.parse(question);
  const schema = markingResultSchema(spec);
  const answers =
    typeof answer === "string"
      ? Object.fromEntries(spec.itemIds.map((id) => [id, answer]))
      : answer;
  const keys = Object.keys(answers);
  if (keys.length !== spec.itemIds.length || !spec.itemIds.every((id) => keys.includes(id))) {
    throw new Error("Expected one answer for every item of the question");
  }
  if (spec.itemIds.some((id) => typeof answers[id] !== "string" || !answers[id].trim())) {
    throw new Error("Expected a non-blank answer");
  }

  if (!hasNumericalRules(spec)) {
    const missing = spec.rubric.filter((part) => !part.numerical).map((part) => part.itemId);
    return { status: "not-auto-markable", reason: `No numerical rule for: ${missing.join(", ")}` };
  }

  const parts = [];
  for (const part of spec.rubric) {
    const check = checkPart(answers[part.itemId] ?? "", part.numerical!);
    // One unresolved part withholds the whole result (ADR-0099).
    if ("unresolved" in check) {
      return { status: "not-auto-markable", reason: `${part.itemId}: ${check.unresolved}` };
    }
    // Certainty in the comparison against the stated rule, as for a choice key (A14).
    parts.push({
      itemId: part.itemId,
      score: check.score,
      markingConfidence: 1,
      feedback: check.feedback,
      // A right answer to the rule shows the step was recalled. A wrong one
      // cannot tell a slip from a recall failure, so code leaves it unknown
      // and the model marker's verdict is the only source of that split (ADR-0159).
      retrieval: check.score === 1 ? "recalled" : "unknown",
    });
  }
  return { status: "marked", result: schema.parse({ parts }) };
}
