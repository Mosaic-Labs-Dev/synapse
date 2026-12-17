// The rule for marking one numerical rubric part (ADR-0099, C71).
// Every field is stated by the author. Nothing here has a default, because a
// tolerance, precision or unit policy from one scheme does not carry to another.

import { z } from "zod";
import type { NumericalQuestionSpec } from "./types.js";

/** An exact decimal: coefficient × 10^exponent. */
export type Decimal = { coefficient: bigint; exponent: number };

const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

/** Parse a decimal string such as "-0.0625" or "1.6e-6" exactly, or return null. */
export function parseDecimal(text: string): Decimal | null {
  const match = DECIMAL.exec(text.trim());
  if (!match) return null;
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
  if (whole === "" && fraction === "") return null;
  const digits = BigInt(`${whole}${fraction}` || "0");
  return {
    coefficient: sign === "-" ? -digits : digits,
    exponent: Number(exponent) - fraction.length,
  };
}

/** Compare two exact decimals: negative, zero or positive. */
export function compareDecimal(a: Decimal, b: Decimal): number {
  const exponent = Math.min(a.exponent, b.exponent);
  const left = a.coefficient * 10n ** BigInt(a.exponent - exponent);
  const right = b.coefficient * 10n ** BigInt(b.exponent - exponent);
  return left === right ? 0 : left < right ? -1 : 1;
}

/** Multiply two exact decimals. */
export function multiplyDecimal(a: Decimal, b: Decimal): Decimal {
  return { coefficient: a.coefficient * b.coefficient, exponent: a.exponent + b.exponent };
}

const decimalText = z
  .string()
  .refine((value) => parseDecimal(value) !== null, "Expected a decimal number as a string");

/** The accepted value, in the rule's unit: one exact value or an interval. */
const Value = z.union([
  z.strictObject({
    equals: decimalText.describe("Use only for a justified exact target"),
  }),
  z
    .strictObject({
      min: decimalText,
      max: decimalText,
      includeMin: z.boolean(),
      includeMax: z.boolean(),
    })
    .describe("Bounds as written in the source. They may sit asymmetrically around a result.")
    .refine(({ min, max, includeMin, includeMax }) => {
      const order = compareDecimal(parseDecimal(min)!, parseDecimal(max)!);
      return order < 0 || (order === 0 && includeMin && includeMax);
    }, "Expected a nonempty interval"),
]);

/** How many digits the written answer must show. Checked separately from the value. */
const Precision = z
  .strictObject({
    kind: z.enum(["decimal-places", "significant-figures"]),
    digits: z.number().int().nonnegative(),
    /** `exact`: exactly this many. `minimum`: at least this many. */
    form: z.enum(["exact", "minimum"]),
  })
  .refine(
    ({ kind, digits }) => kind !== "significant-figures" || digits >= 1,
    "Expected at least one significant figure",
  );

const Conversion = z.strictObject({
  symbol: z.string().regex(/\S/),
  /** One of this unit equals `factor` of the rule's unit. */
  factor: decimalText.refine((value) => parseDecimal(value)!.coefficient > 0n, "Expected > 0"),
});

/** The unit the learner writes, if any. */
const Unit = z.union([
  /** A bare number: the quantity is dimensionless or the prompt fixes the unit. */
  z.strictObject({ kind: z.literal("none") }),
  z
    .strictObject({
      /** `required`: a bare number earns no credit. `optional`: a bare number is read in `symbol`. */
      kind: z.enum(["required", "optional"]),
      symbol: z.string().regex(/\S/),
      /** Other units accepted for full credit, each with an exact factor. */
      conversions: z.array(Conversion),
      /** Whether an SI prefix on `symbol` (for example mJ for J) is accepted for full credit. */
      acceptSiPrefixes: z.boolean(),
    })
    .refine(
      ({ symbol, conversions }) =>
        new Set([symbol, ...conversions.map((c) => c.symbol)]).size === conversions.length + 1,
      "Expected distinct unit symbols",
    ),
]);

/**
 * An evidenced rule for one numerical rubric part. A part earns its marks only
 * when the value, the written precision and the unit all meet the rule.
 */
export const NumericalRule = z.strictObject({
  /** The scheme, page and part the rule comes from, or the derivation for a new task. */
  source: z.string().regex(/\S/),
  value: Value,
  /** null when the source sets no rule for written digits. */
  precision: Precision.nullable(),
  unit: Unit,
});
export type NumericalRule = z.infer<typeof NumericalRule>;

/**
 * Whether code may mark the question: every rubric part carries a rule (C71).
 * Otherwise the answer goes to the model marker.
 */
export function hasNumericalRules(question: Pick<NumericalQuestionSpec, "rubric">): boolean {
  return question.rubric.every((part) => part.numerical !== undefined);
}
