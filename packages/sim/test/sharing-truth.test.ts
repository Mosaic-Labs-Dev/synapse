import { describe, expect, it } from "vitest";
import { sharingAbilities, sharingBasis } from "../src/sharing-truth.js";

function dot(a: number[], b: number[]) {
  return a.reduce((sum, x, j) => sum + x * b[j]!, 0);
}

describe("prerequisite-correlated ability", () => {
  it("recovers one- and two-hop correlations even with the root listed last", () => {
    const rho = 0.5;
    const [tip, mid, root] = sharingBasis([[1], [2], []], rho);
    expect(dot(root!, mid!)).toBeCloseTo(rho, 12);
    expect(dot(root!, tip!)).toBeCloseTo(rho ** 2, 12);
    expect(sharingBasis([[1], [2], []], 1)).toEqual([
      [0, 0, 1],
      [0, 0, 1],
      [0, 0, 1],
    ]);
  });

  it("normalises a diamond with correlated parents and ignores duplicate links", () => {
    const rho = 0.5;
    const rows = sharingBasis([[], [0], [0], [1, 2, 2]], rho);
    expect(rows).toEqual(sharingBasis([[], [0], [0], [1, 2]], rho));
    for (const row of rows) expect(dot(row, row)).toBeCloseTo(1, 12);
    expect(dot(rows[1]!, rows[2]!)).toBeCloseTo(rho ** 2, 12);
    expect(dot(rows[0]!, rows[3]!)).toBeCloseTo((2 * rho ** 2) / Math.sqrt(2 + 2 * rho ** 2), 12);
  });

  it("adds the student's level and each item's own topic once, outside propagation", () => {
    const draws = { student: 1, topic: [2, -2], item: [1, -1] };
    const sd = { student: 1, topic: 2, item: 3 };
    const sample = (rho: number, item: number) =>
      sharingAbilities(sharingBasis([[], [0]], rho), [0, 1], { ...sd, item }, draws);
    expect(sample(0, sd.item)).toEqual([8, -6]);
    expect(sample(1, sd.item)).toEqual([8, 0]);
    expect(sample(1, 0)).toEqual(sample(0, 0));
  });

  it("rejects invalid graphs even without residual sharing", () => {
    expect(() => sharingBasis([[], [2], [1]], 0)).toThrow(/Cycle/);
    expect(() => sharingBasis([[0]], 1)).toThrow(/Cycle/);
    expect(() => sharingBasis([[1]], 0)).toThrow(/parent/);
    for (const rho of [-1, 2, NaN]) expect(() => sharingBasis([[]], rho)).toThrow(/rho/);
  });

  it("rejects malformed spreads and innovations", () => {
    const sd = { student: 1, topic: 1, item: 1 };
    const draws = { student: 1, topic: [1], item: [1] };
    const sample = (item: number, topic: number, values: number[]) =>
      sharingAbilities([[1]], [topic], { ...sd, item }, { ...draws, item: values });
    expect(() => sample(-1, 0, [1])).toThrow(/spreads/);
    expect(() => sample(1, 1, [1])).toThrow(/topic/);
    expect(() => sample(1, 0, [])).toThrow(/innovation/);
    expect(() => sample(1, 0, [NaN])).toThrow(/Nonfinite/);
  });
});
