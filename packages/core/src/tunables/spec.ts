// What a tunable looks like (ADR-0047, ADR-0048).
//
// Every tunable has an ID matching docs/parameters.md, a type, an allowed
// range and a description. A value of `null` means the register says TBD:
// nobody has picked a number yet, and code must not invent one.

import { z } from "zod";

/** Register IDs look like B7 or C21. */
const TunableId = z.string().regex(/^[ABC]\d+$/, "IDs match docs/parameters.md, such as B7 or C21");

const common = {
  /** Short name, as in the register. */
  name: z.string().min(1),
  description: z.string().min(1),
  /** Register group: B is learned per student, C is a hard-coded guess. */
  group: z.enum(["B", "C"]),
  /** Lowest allowed value (inclusive). Only bounds that follow from logic. */
  min: z.number().optional(),
  /** Highest allowed value (inclusive). */
  max: z.number().optional(),
};

const NumberSpec = z.object({
  ...common,
  type: z.literal("number"),
  integer: z.boolean().default(false),
  value: z.number().nullable(),
});

const NumberListSpec = z.object({
  ...common,
  type: z.literal("number-list"),
  /** Exact number of entries, if fixed. */
  length: z.number().int().positive().optional(),
  value: z.array(z.number()).nullable(),
});

/** A pair such as "10 to 15 questions". */
const RangeSpec = z.object({
  ...common,
  type: z.literal("range"),
  integer: z.boolean().default(false),
  value: z.object({ low: z.number(), high: z.number() }).nullable(),
});

/** One number per named key, such as a time per question format. */
const NumberMapSpec = z.object({
  ...common,
  type: z.literal("number-map"),
  /** The keys a value must have, exactly. */
  keys: z.array(z.string().min(1)).min(1),
  value: z.record(z.string(), z.number()).nullable(),
});

export const TunableSpec = z.discriminatedUnion("type", [
  NumberSpec,
  NumberListSpec,
  RangeSpec,
  NumberMapSpec,
]);
export type TunableSpec = z.infer<typeof TunableSpec>;

/** The whole tunables file: a map from register ID to spec. */
export const TunablesFile = z.record(TunableId, TunableSpec);
export type TunablesFile = z.infer<typeof TunablesFile>;

/** The value type for each kind of tunable. */
export type TunableValue =
  number | number[] | { low: number; high: number } | Record<string, number>;

/**
 * Checks a candidate value against a spec's type and range.
 * Returns a list of problems; an empty list means the value is allowed.
 */
export function checkValue(spec: TunableSpec, value: unknown): string[] {
  const problems: string[] = [];
  const inRange = (n: number, what: string) => {
    if (!Number.isFinite(n)) problems.push(`${what} must be a finite number`);
    if (spec.min !== undefined && n < spec.min) problems.push(`${what} is below ${spec.min}`);
    if (spec.max !== undefined && n > spec.max) problems.push(`${what} is above ${spec.max}`);
  };

  switch (spec.type) {
    case "number":
      if (typeof value !== "number") return ["must be a number"];
      inRange(value, "value");
      if (spec.integer && !Number.isInteger(value)) problems.push("value must be a whole number");
      break;
    case "number-list":
      if (!Array.isArray(value) || !value.every((v) => typeof v === "number")) {
        return ["must be a list of numbers"];
      }
      if (spec.length !== undefined && value.length !== spec.length) {
        problems.push(`must have exactly ${spec.length} entries`);
      }
      value.forEach((v, i) => inRange(v, `entry ${i}`));
      break;
    case "range": {
      const parsed = z.object({ low: z.number(), high: z.number() }).safeParse(value);
      if (!parsed.success) return ["must be { low, high }"];
      const { low, high } = parsed.data;
      inRange(low, "low");
      inRange(high, "high");
      if (low > high) problems.push("low must not be above high");
      if (spec.integer && !(Number.isInteger(low) && Number.isInteger(high))) {
        problems.push("low and high must be whole numbers");
      }
      break;
    }
    case "number-map": {
      const parsed = z.record(z.string(), z.number()).safeParse(value);
      if (!parsed.success) return ["must be a map of names to numbers"];
      const keys = Object.keys(parsed.data).sort();
      const expected = [...spec.keys].sort();
      if (keys.join() !== expected.join()) {
        problems.push(`must have exactly the keys ${expected.join(", ")}`);
      }
      for (const [key, n] of Object.entries(parsed.data)) inRange(n, key);
      break;
    }
  }
  return problems;
}
