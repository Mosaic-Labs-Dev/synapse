import { describe, expect, it } from "vitest";
import { PRACTICE_FORMATS, loadTunables, settingsFromTunables } from "@synapse/core";
import { actions, cases, comparison, memories, nextPicks, probes } from "../src/deferral.js";
import { ScaledFsrsMemory, PowerLawMemory } from "../src/students.js";

const settings = settingsFromTunables(await loadTunables());
const truth = new ScaledFsrsMemory(settings.fsrs, 1, 0);

describe("one-step deferral study (#340)", () => {
  it("counts all formats, including observations that neither policy grades", () => {
    for (const format of PRACTICE_FORMATS) {
      const rows = cases.filter((r) => r.format === format).map((r) => actions(r.event));
      const n = format === "multiple-choice" ? 10 : 8;
      expect(rows).toHaveLength(n);
      const coverage = comparison(rows, (a) => Number(a !== "skip"));
      expect(coverage.defer).toBe(4 / n);
      expect(coverage.again).toBe(5 / n);
      expect(coverage.slope).toBeCloseTo(1 / n);
    }
    expect(actions("failure then assisted success")).toEqual({ defer: "again", again: "again" });
    expect(actions("failure despite help")).toEqual({ defer: "again", again: "again" });
    for (const event of [
      "assisted success only",
      "flagged right guess",
      "wrong option alone",
      "right option alone",
      "unknown verdict",
    ] as const) {
      expect(actions(event)).toEqual({ defer: "skip", again: "skip" });
    }
  });

  it("leaves a skipped timestamp alone and reproduces the shared delayed probe in #166", () => {
    const states = memories(settings);
    expect(states.skip.lastReview).toBe("2026-01-01T09:00:00.000Z");
    expect(states.again.lastReview).toBe("2026-01-04T09:00:00.000Z");
    const rows = probes(settings, truth, "again", 7);
    expect(rows).toHaveLength(42);
    const wrong = rows.find((r) => r.event === "flagged wrong guess")!;
    expect(wrong.defer.p).toBeCloseTo(0.77437, 5);
    expect(wrong.again.p).toBeCloseTo(0.68368, 5);
    expect(wrong.q).toBe(wrong.again.p);
    expect(wrong.defer.bias).toBeCloseTo(wrong.defer.p - wrong.again.p);
    expect(wrong.again.bias).toBe(0);
    expect(rows.filter((r) => r.defer.p !== r.again.p)).toHaveLength(PRACTICE_FORMATS.length);
    const bias = comparison(rows, (r) => r.bias);
    expect(bias.slope).toBeCloseTo(((wrong.again.p - wrong.defer.p) * 5) / 42);
    expect(bias.defer + bias.slope).toBeCloseTo(bias.again);
  });

  it("can overpredict, underpredict or match with the same forecasts", () => {
    const bias = (effect: "again" | "skip" | "good") =>
      comparison(probes(settings, truth, effect, 7), (r) => r.bias).defer;
    expect(bias("again")).toBeGreaterThan(0);
    expect(bias("skip")).toBe(0);
    expect(bias("good")).toBeLessThan(0);
    const sameDay = probes(settings, truth, "again", 0.01);
    expect(comparison(sameDay, (r) => r.bias).slope).toBeGreaterThan(0);
    const power = probes(settings, new PowerLawMemory(), "again", 7);
    expect(comparison(power, (r) => r.bias).defer).toBeLessThan(0);
    expect(power.map((r) => r.defer.p)).toEqual(
      probes(settings, truth, "again", 7).map((r) => r.defer.p),
    );
  });

  it("can be unbiased even when only the failures get a grade in the assisted subset", () => {
    const assisted = probes(settings, truth, "skip", 7).filter(
      (r) => r.event === "failure despite help" || r.event === "assisted success only",
    );
    expect(assisted).toHaveLength(10);
    expect(assisted.every((row) => row.defer.bias === 0 && row.again.bias === 0)).toBe(true);
  });

  it("scores both branches before mixing, including the loss on deferred cases", () => {
    const rows = probes(settings, truth, "skip", 7);
    const loss = comparison(rows, (r) => r.brier);
    const wrong = rows.find((r) => r.event === "flagged wrong guess")!;
    // With the true probability as forecast, Brier regret for switching is (p − q)^2.
    expect(loss.slope).toBeCloseTo((5 / 42) * (wrong.again.p - wrong.q) ** 2, 10);
    expect(loss.defer).toBeCloseTo(rows.reduce((s, r) => s + r.q * (1 - r.q), 0) / 42, 10);
  });

  it("pairs the same rival and draws, showing opposite repeat changes and unchanged picks", () => {
    const v0 = nextPicks(settings, "v0");
    const v1 = nextPicks(settings, "v1");
    for (const grid of [v0, v1]) {
      expect(grid).toHaveLength(144);
      expect(
        grid.every((r) => r.skip.rival === r.again.rival && r.skip.rival === r.good.rival),
      ).toBe(true);
      expect(
        grid.some((r) => r.skip.repeat === r.again.repeat && r.skip.target !== r.again.target),
      ).toBe(true);
    }
    expect(v0.filter((r) => r.skip.repeat && !r.again.repeat)).toHaveLength(96);
    expect(v1.filter((r) => !r.skip.repeat && r.again.repeat)).toHaveLength(142);
  });
});
