import { loadTunables, settingsFromTunables } from "@synapse/core";
import { describe, expect, it } from "vitest";
import { EVIDENCE } from "../src/students.js";
import { estimates, replay, study } from "./pace-updates.js";

describe("synthetic pace comparison (#308)", () => {
  it("reproduces the simulator's sequential update including the first weight", () => {
    let m = 0;
    let v = 0.25;
    const past: number[] = [];
    for (const y of [1, -1, 0]) {
      const weight = v / (v + 0.09);
      m += weight * (y - m);
      v *= 1 - weight;
      past.push(y);
      const { current, fixed } = estimates(past);
      expect(current.logFactor).toBeCloseTo(m);
      expect(current.predictionSd ** 2).toBeCloseTo(v + 0.09);
      expect(fixed.logFactor).toBe(0);
    }
  });

  it("shrinks a noisy history further than a steady one with the same average log ratio", () => {
    expect(estimates([1]).local.predictionSd).toBeNull();
    expect(estimates([1, 1]).local.predictionSd).toBeNull();
    const steady = estimates([0, 0, 1]);
    const noisy = estimates([-1, 1, 1]);
    expect(noisy.current).toEqual(steady.current);
    expect(noisy.local.logFactor).toBeLessThan(steady.local.logFactor);
    expect(noisy.local.predictionSd!).toBeGreaterThan(steady.local.predictionSd!);
  });

  it("uses only earlier positive times relative to the format and difficulty baseline", async () => {
    const settings = settingsFromTunables(await loadTunables());
    const predict = (minutes: number | null, holdout: number) =>
      replay(settings, 0, [
        { baseline: settings.questionMinutes.worded, minutes: settings.questionMinutes.worded },
        { baseline: 1, minutes },
        { baseline: settings.questionMinutes.card, minutes: holdout },
      ])[2]!.predictions;
    const missing = predict(null, 1);
    expect(missing.current.forecast).toBe(settings.questionMinutes.card);
    expect(predict(0, Math.E)).toEqual(missing);
    expect(predict(Math.E, 1)).toEqual(predict(Math.E, Math.E));
    expect(predict(Math.E, 1).current.forecast).toBeGreaterThan(missing.current.forecast);
  });

  it("rescales each wide draw to preserve the ordinary conditional mean", async () => {
    const scenarios = await study();
    const wide = scenarios.find((s) => s.scenario === "wide")!.histories;
    const held = scenarios.find((s) => s.scenario === "sameMean")!.histories;
    // E[exp(error)] = exp(variance / 2). B10's historical ordinary variance is 0.09.
    const ordinaryMean = Math.exp(0.09 / 2);
    const wideMean = Math.exp(EVIDENCE.timeNoise ** 2 / 2);
    wide.forEach((history, learner) => {
      history.forEach(({ minutes }, day) => {
        const adjusted = held[learner]![day]!.minutes!;
        expect(adjusted / minutes!).toBeCloseTo(ordinaryMean / wideMean);
      });
    });
  });

  it("holds later targets and draws fixed, with reversals only under additive costs", async () => {
    const scenarios = await study();
    const histories = (name: string) => scenarios.find((s) => s.scenario === name)!.histories;
    const ordinary = histories("ordinary");
    const breakMinutes = (await loadTunables()).get<number[]>("C52")[1]!;
    ordinary.forEach((history, learner) => {
      const first = history[0]!.minutes!;
      expect(histories("interrupted")[learner]![0]!.minutes).toBe(first + breakMinutes);
      expect(histories("missing")[learner]![0]!.minutes).toBeNull();
      expect(histories("fluent")[learner]![0]!.minutes).toBe(first * Math.exp(-EVIDENCE.timeNoise));
    });
    histories("persistent").forEach((history, learner) => {
      const once = histories("fluent")[learner]!;
      expect(history[0]).toEqual(once[0]);
      expect(history[1]!.predictions).toEqual(once[1]!.predictions);
      expect(history[1]!.minutes!).toBeLessThan(once[1]!.minutes!);
    });
    for (const name of ["interrupted", "fluent", "missing"]) {
      histories(name).forEach((history, learner) => {
        expect(history.slice(1).map((r) => r.minutes)).toEqual(
          ordinary[learner]!.slice(1).map((r) => r.minutes),
        );
      });
    }
    for (const { histories } of scenarios) {
      for (const h of histories) {
        const first = Object.values(h[0]!.predictions);
        expect(new Set(first.map((p) => p.forecast)).size).toBe(1);
        expect(new Set(first.map((p) => p.full)).size).toBe(1);
        expect(
          h.every(
            ({ predictions }) =>
              new Set(Object.values(predictions).map((p) => p.answerOnly)).size === 1,
          ),
        ).toBe(true);
      }
    }
    expect(
      histories("interrupted").some(
        (h) => h[1]!.predictions.current.full !== h[1]!.predictions.fixed.full,
      ),
    ).toBe(true);
  });
});
