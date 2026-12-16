import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, Fsrs, loadTunables } from "@synapse/core";
import { comparePartialRecall, excessLoss, forecasts } from "../src/partial-recall.js";

const fsrs = Fsrs.fromTunables(await loadTunables());
// The existing memory, dates and rounded reference forecasts from study #166.
const start = new Date("2026-01-01T09:00Z");
const attempt = new Date("2026-01-04T09:00Z");
const probe = new Date("2026-01-11T09:00Z");
const prior = fsrs.review(undefined, "good", start, DEFAULT_OPTIONS.plannedRetention);
const share = 0.75; // Working mark from core/test/marking-result.test.ts

describe("partial credit on an existing memory", () => {
  it("keeps an unknown criterion unresolved and preserves the original clock", () => {
    const before = { ...prior };
    const p = forecasts(fsrs, prior, attempt, probe, share);
    expect(prior).toEqual(before);
    expect(p.absent).toBe(p.defer);
    expect(p.defer).toBe(fsrs.recallAt(prior, probe));
    expect(p.defer).toBeCloseTo(0.774, 3);
    expect(p.pass).toBeCloseTo(0.94, 3);
    expect(p.fail).toBeCloseTo(0.684, 3);
    expect(p.hard).toBeCloseTo(0.918, 3);
    expect((p.fractional - p.fail) / (p.pass - p.fail)).toBeCloseTo(share);
  });

  it("scores the discounted forecast on both probe outcomes, including after deferral", () => {
    const p = forecasts(fsrs, prior, attempt, probe, share);
    for (const q of [0, p.hard, 1]) {
      const loss = excessLoss(p, q);
      for (const w of [0, share, 1]) {
        const pred = (1 - w) * p.defer + w * p.fractional;
        const expected = q * (1 - pred) ** 2 + (1 - q) * pred ** 2;
        const excess = loss.defer + loss.linear * w + loss.quadratic * w ** 2;
        expect(excess + q * (1 - q)).toBeCloseTo(expected, 12);
        if (w === 1) expect(excess).toBeCloseTo(loss.fractional, 12);
      }
    }
  });

  it("rejects non-partial marks and non-forward comparisons", () => {
    for (const x of [0, 1, NaN]) {
      expect(() => forecasts(fsrs, prior, attempt, probe, x)).toThrow(RangeError);
    }
    expect(() => forecasts(fsrs, prior, attempt, attempt, share)).toThrow(RangeError);
    expect(() => forecasts(fsrs, prior, probe, attempt, share)).toThrow(RangeError);
  });

  it("retains all probe delays and changes the fractional effect with score and lag", () => {
    const rows = comparePartialRecall(fsrs).filter(
      (r) => r.model === "matched" && r.effect === "again",
    );
    for (const delay of [0.01, 1, 7, 30]) {
      const probeRows = rows.filter((r) => r.delay === delay);
      expect(probeRows.map((r) => r.share)).toEqual([1 - share, 1 / 2, share]);
      expect(new Set(probeRows.map((r) => r.q)).size).toBe(1);
      for (const row of probeRows) expect(row.loss.absent).toBe(row.loss.defer);
    }
    const early = rows.find((r) => r.delay === 1 && r.share === 1 - share)!;
    const late = rows.find((r) => r.delay === 7 && r.share === 1 - share)!;
    expect(early.p.fractional).toBeGreaterThan(early.p.defer);
    expect(late.p.fractional).toBeLessThan(late.p.defer);
  });

  it("pairs forecasts across hidden effects and exposes a change in ranking", () => {
    const cases = comparePartialRecall(fsrs);
    const week = cases.filter((r) => r.delay === 7 && r.share === share);
    const effects = ["again", "none", "hard", "good"];
    for (const model of ["matched", "fast", "slow", "power"]) {
      expect(week.filter((r) => r.model === model).map((r) => r.effect)).toEqual(effects);
    }
    for (const { p } of week) expect(p).toEqual(week[0]!.p);

    const matched = week.filter((r) => r.model === "matched");
    const failure = matched.find((r) => r.effect === "again")!;
    const success = matched.find((r) => r.effect === "good")!;
    expect(failure.loss.fail).toBe(0);
    expect(failure.loss.defer).toBeLessThan(failure.loss.hard);
    expect(success.loss.pass).toBe(0);
    expect(success.loss.hard).toBeLessThan(success.loss.defer);
    // PowerLawMemory adds a trace on either review, regardless of grade.
    const traces = week.filter((r) => r.model === "power" && r.effect !== "none");
    expect(new Set(traces.map((r) => r.q)).size).toBe(1);
  });
});
