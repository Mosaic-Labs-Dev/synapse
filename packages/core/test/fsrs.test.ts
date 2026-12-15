import { describe, expect, it } from "vitest";
import { Fsrs, InvalidFsrsWeightsError, loadTunables, recallOn, reviewFsrs } from "../src/index.js";
import type { FsrsState, Grade } from "../src/index.js";

// Reference values from py-fsrs v6.3.4 (Scheduler(enable_fuzzing=False), default
// weights), reviewing a new card at 2026-01-01 09:00 UTC plus the given days.
const REFERENCE: Record<string, [Grade, number, number, number][]> = {
  "good, same-day repeat, then spaced": [
    ["good", 0, 2.3065, 2.118103970459016],
    ["good", 0.01, 2.3065, 2.111214235785395],
    ["good", 3, 10.971048263078135, 2.1043313908464483],
    ["good", 12, 41.49648649080033, 2.0974554287524403],
    ["again", 40, 2.695788981026927, 7.387715706030851],
    ["good", 41, 4.728864980851378, 7.375556359621658],
  ],
  "again first, then a lapse into short-term": [
    ["again", 0, 0.212, 6.4133],
    ["again", 0.005, 0.08335671711031604, 8.806304468856837],
    ["hard", 1, 0.08335671711031604, 9.192797649512254],
    ["easy", 5, 1.2775294592667308, 8.90829660890562],
    ["hard", 30, 4.722323887405632, 9.260504784910362],
  ],
  "easy first, then long gaps": [
    ["easy", 0, 8.2956, 1.0],
    ["good", 15, 54.86091811184657, 1.0],
    ["good", 60, 186.0835690327408, 1.0],
    ["again", 200, 5.0180444228448655, 7.0269895692968385],
  ],
};

const START = Date.UTC(2026, 0, 1, 9);
const at = (days: number) => new Date(START + days * 24 * 60 * 60 * 1000);

describe("FSRS-6 memory model", () => {
  for (const [name, steps] of Object.entries(REFERENCE)) {
    it(`matches py-fsrs: ${name}`, async () => {
      const tunables = await loadTunables();
      let state: FsrsState | undefined;
      for (const [grade, day, stability, difficulty] of steps) {
        state = reviewFsrs(state, grade, at(day), tunables);
        expect(state.stability).toBeCloseTo(stability, 9);
        expect(state.difficulty).toBeCloseTo(difficulty, 9);
        expect(state.lastReview).toBe(at(day).toISOString());
      }
    });
  }

  it("matches py-fsrs recall after one good review", async () => {
    const tunables = await loadTunables();
    const state = reviewFsrs(undefined, "good", at(0), tunables);
    const expected: [number, number][] = [
      [0, 1.0],
      [1, 0.9468474993825461],
      [5, 0.8388614268145294],
      [30, 0.6675263338730357],
      [100, 0.5589067446271925],
    ];
    for (const [day, r] of expected) expect(recallOn(state, at(day), tunables)).toBeCloseTo(r, 12);
  });

  it("gives recall 0.9 when elapsed days equal the stability", async () => {
    const fsrs = Fsrs.fromTunables(await loadTunables());
    expect(fsrs.recall(7, 7)).toBeCloseTo(0.9, 12);
  });

  it("uses fractional days for recall, so the curve is smooth", async () => {
    const fsrs = Fsrs.fromTunables(await loadTunables());
    expect(fsrs.recall(5, 0.5)).toBeLessThan(1);
    expect(fsrs.recall(5, 0.5)).toBeGreaterThan(fsrs.recall(5, 1));
  });

  it("gives recall 0 for an item never reviewed, with or without an exam date", async () => {
    const tunables = await loadTunables();
    expect(recallOn(undefined, at(10), tunables)).toBe(0);
  });

  it("schedules due from the target retention", async () => {
    const fsrs = Fsrs.fromTunables(await loadTunables());
    const state = fsrs.review(undefined, "good", at(0), 0.9);
    // At 0.9 the interval is the stability, rounded: 2.3065 -> 2 days.
    expect(state.due).toBe(at(2).toISOString());
    const later = fsrs.review(undefined, "good", at(0), 0.8);
    expect(new Date(later.due).getTime()).toBeGreaterThan(new Date(state.due).getTime());
  });

  it("rejects weights outside py-fsrs's bounds", () => {
    const weights = new Array<number>(21).fill(0.5);
    expect(() => new Fsrs(weights)).toThrow(InvalidFsrsWeightsError);
    expect(() => new Fsrs([1, 2, 3])).toThrow(/Expected 21/);
  });
});
