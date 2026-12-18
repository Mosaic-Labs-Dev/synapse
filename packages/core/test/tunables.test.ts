import { describe, expect, it } from "vitest";
import {
  InvalidTunablesError,
  loadTunables,
  parseTunables,
  Tunables,
  TunableNotSetError,
} from "../src/index.js";

const sample = `
B7:
  name: Target retention
  description: FSRS desired retention.
  group: B
  type: number
  min: 0
  max: 1
  value: 0.9
C13:
  name: Discrimination
  description: Fixed discrimination.
  group: C
  type: number
  min: 0
  value: null
C9:
  name: Items per question
  description: Tags per question.
  group: C
  type: range
  integer: true
  min: 1
  value: { low: 1, high: 3 }
`;

describe("tunables file", () => {
  it("loads the file that ships with core", async () => {
    const tunables = await loadTunables();
    expect(tunables.number("B7")).toBe(0.9);
    expect(tunables.get<number[]>("B6")).toHaveLength(21);
  });

  it("leaves the generated option count unset and enforces the A12 minimum", async () => {
    const defaults = await loadTunables();
    expect(defaults.sourceOf("C74")).toBe("unset");
    expect(() => defaults.number("C74")).toThrow(TunableNotSetError);
    expect(() => defaults.withOverride({}, "C74", "manual", 1)).toThrow(/below 2/);
    expect(() => defaults.withOverride({}, "C74", "manual", 2.5)).toThrow(/whole number/);

    const overrides = defaults.withOverride({}, "C74", "manual", 2);
    expect(defaults.forStudent(overrides).number("C74")).toBe(2);
  });

  it("rejects IDs that don't look like register IDs", () => {
    expect(() => parseTunables(sample.replace("B7:", "retention:"))).toThrow(InvalidTunablesError);
  });

  it("rejects a default outside its range", () => {
    expect(() => parseTunables(sample.replace("value: 0.9", "value: 1.5"))).toThrow(/above 1/);
  });

  it("fails loudly when code reads a TBD value", () => {
    const tunables = new Tunables(parseTunables(sample));
    expect(() => tunables.get("C13")).toThrow(TunableNotSetError);
    expect(tunables.sourceOf("C13")).toBe("unset");
  });

  it("refuses unknown IDs", () => {
    const tunables = new Tunables(parseTunables(sample));
    expect(() => tunables.get("C99")).toThrow(/Unknown tunable/);
  });
});

describe("per-student overrides", () => {
  const defaults = new Tunables(parseTunables(sample));

  it("uses manual over learned over default", () => {
    let overrides = defaults.withOverride({}, "B7", "learned", 0.85);
    expect(defaults.forStudent(overrides).number("B7")).toBe(0.85);
    expect(defaults.forStudent(overrides).sourceOf("B7")).toBe("learned");

    overrides = defaults.withOverride(overrides, "B7", "manual", 0.95, "student asked");
    expect(defaults.forStudent(overrides).number("B7")).toBe(0.95);

    // Clearing the manual value falls back to the learned one, which was kept.
    overrides = defaults.withoutManual(overrides, "B7");
    expect(defaults.forStudent(overrides).number("B7")).toBe(0.85);
  });

  it("validates overrides against the spec", () => {
    expect(() => defaults.withOverride({}, "B7", "manual", 2)).toThrow(/above 1/);
    expect(() => defaults.withOverride({}, "C9", "manual", { low: 3, high: 1 })).toThrow(
      /low must not be above high/,
    );
    expect(() => defaults.withOverride({}, "C9", "manual", { low: 1.5, high: 2 })).toThrow(
      /whole numbers/,
    );
  });

  it("lets a student fill in a TBD value", () => {
    const overrides = defaults.withOverride({}, "C13", "manual", 1.2);
    expect(defaults.forStudent(overrides).number("C13")).toBe(1.2);
  });
});
