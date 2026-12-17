import { loadTunables, settingsFromTunables } from "@synapse/core";
import { describe, expect, it } from "vitest";
import { history, refitLosses, replay } from "../src/initial-uncertainty.js";

describe("initial uncertainty experiment", () => {
  it("scores before updating and uses the last posterior on a repeat", async () => {
    const settings = settingsFromTunables(await loadTunables());
    const record = history(1, { mean: 0, spread: 1, noise: 0 }, 1, 2, 1);
    // Equal difficulties, same answer twice. At zero the first prediction is 1/2.
    record.answers = record.answers.map((a) => ({ ...a, difficulty: 0, correct: true }));
    const run = (width: number) => replay(record, settings, width, 1, 0.8);
    const wide = run(1.5);
    expect(wide.losses[0]).toBeCloseTo(Math.log(2), 8);
    expect(wide.losses[1]).toBeLessThan(wide.losses[0]!);
    expect(wide.losses[1]).toBeLessThan(run(0.5).losses[1]!);
    expect(wide.length).toBe(1);
    expect(run(0.5).length).toBeNull();
  });

  it("keeps the truth paired under difficulty noise and replays the same draws", async () => {
    const settings = settingsFromTunables(await loadTunables());
    const student = (noise: number) => history(286, { mean: -1, spread: 1, noise }, 15, 4, 1);
    const exact = student(0);
    const noisy = student(1);
    expect(exact.answers.map((a) => a.correct)).toEqual(noisy.answers.map((a) => a.correct));
    expect(exact.answers[0]!.difficulty).not.toBe(noisy.answers[0]!.difficulty);
    const run = replay(exact, settings, 1.5, 10, 0.8);
    expect(exact.course.has(run.thompson)).toBe(true);
    expect(exact.course.has(run.greedy)).toBe(true);
    expect(run).toEqual(replay(student(0), settings, 1.5, 10, 0.8));
  });

  it("chooses on a prefix alone and never rescores earlier predictions", () => {
    const start = [1, 1, 1, 1];
    const alternative = [0, 0, 4, 4];
    expect(refitLosses(start, [start, alternative], 2)).toEqual([1, 1, 4, 4]);
    expect(refitLosses(start, [start, alternative], 3)).toEqual(start);
    expect(() => refitLosses(start, [start], 4)).toThrow(RangeError);
    expect(() => refitLosses(start, [[]], 1)).toThrow(RangeError);
  });
});
