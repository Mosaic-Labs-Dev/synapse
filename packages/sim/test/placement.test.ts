import { describe, expect, it } from "vitest";
import { answerLoss, placementLength } from "../src/placement.js";

describe("placement diagnostics", () => {
  it("scores the observed outcome and preserves impossible predictions", () => {
    expect(answerLoss(0.25, true)).toBeCloseTo(Math.log(4));
    expect(answerLoss(0.25, false)).toBeCloseTo(Math.log(4 / 3));
    expect(answerLoss(1, false)).toBe(Infinity);
    expect(answerLoss(0, true)).toBe(Infinity);
    expect(() => answerLoss(NaN, true)).toThrow(RangeError);
  });

  it("distinguishes a first crossing on the last answer from a censored run", () => {
    expect(placementLength([0.9, 0.8, 0.7], 0.8)).toBe(2);
    expect(placementLength([0.9, 0.8], 0.8)).toBe(2);
    expect(placementLength([0.9], 0.8)).toBeNull();
    expect(placementLength([], 0.8)).toBeNull();
    expect(() => placementLength([], 1)).toThrow(RangeError);
  });
});
