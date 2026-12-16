import { loadTunables, settingsFromTunables } from "@synapse/core";
import { describe, expect, it } from "vitest";
import { evaluateWindow, forecastWindow, studyWindow } from "../src/exam-windows.js";

const settings = settingsFromTunables(await loadTunables());
const config = { seed: 460, items: 5, days: 12, model: "matched" } as const;

describe("exam windows", () => {
  it("rolls each undated forecast without shortening it towards the end of the run", () => {
    for (const horizon of [30, 90, 365] as const) {
      expect(forecastWindow(horizon, 0)).toEqual({ first: 1, last: horizon });
      expect(forecastWindow(horizon, 108)).toEqual({ first: 109, last: 108 + horizon });
    }
  });

  it("uses the remaining inclusive calendar dates without moving the upper bound", () => {
    const april = { first: 82, last: 111 };
    expect(forecastWindow(april, 0)).toEqual(april);
    expect(forecastWindow(april, 82)).toEqual({ first: 83, last: 111 });
    expect(forecastWindow(april, 110)).toEqual({ first: 111, last: 111 });
    expect(() => forecastWindow(april, 111)).toThrow(RangeError);
    expect(() => forecastWindow({ first: 2, last: 1 }, 0)).toThrow(RangeError);
    expect(() => forecastWindow(30, -1)).toThrow(RangeError);
  });

  it("changes assessment weights after study and excludes dates outside the window", () => {
    const run = { marks: [100, 0, 1, 2, 100] };
    const { early, uniform, late } = evaluateWindow(run, 2, 4);
    expect(early).toBeCloseTo(4 / 6);
    expect(uniform).toBe(1);
    expect(late).toBeCloseTo(8 / 6);
    expect(evaluateWindow(run, 4, 4)).toEqual({ early: 2, uniform: 2, late: 2 });
    expect(() => evaluateWindow(run, 0, 1)).toThrow(RangeError);
    expect(() => evaluateWindow(run, 1, 6)).toThrow(RangeError);
  });

  it("keeps every earlier choice, outcome and cost when the evaluation is moved", () => {
    for (const policy of [30, 90, 365, { first: 5, last: 14 }] as const) {
      const full = studyWindow(settings, policy, config);
      const prefix = studyWindow(settings, policy, { ...config, days: 7 });
      expect(full.picks.slice(0, 7)).toEqual(prefix.picks);
      expect(full.marks.slice(0, 7)).toEqual(prefix.marks);
      expect(prefix.minutes).toBe(7 * settings.questionMinutes.worded);
      expect(full.minutes).toBe(12 * settings.questionMinutes.worded);
      expect(full.picks).toHaveLength(12);
      expect(full.marks.every((v) => v >= 0 && v <= config.items)).toBe(true);
    }
  });

  it("counts the first opportunity at day zero and only completed gaps", () => {
    const run = studyWindow(settings, 30, { ...config, items: 1, days: 4 });
    expect(run.firstStudy).toEqual([0]);
    expect(run.gaps).toEqual([1, 1, 1]);
    expect(run.picks).toEqual([0, 0, 0, 0]);
    const short = studyWindow(settings, 30, { ...config, days: 1 });
    expect(short.firstStudy.filter((d) => d === null)).toHaveLength(4);
    expect(short.gaps).toEqual([]);
  });

  it("hides the forgetting law from the first choice but uses it for the probe", () => {
    const first = (model: "fast" | "slow") =>
      studyWindow(settings, 90, { ...config, days: 1, model });
    expect(first("fast").picks).toEqual(first("slow").picks);
    expect(first("fast").marks[0]).toBeLessThan(first("slow").marks[0]!);
  });

  it("rejects an empty course or a run past the last announced day", () => {
    expect(() => studyWindow(settings, 90, { ...config, items: 0 })).toThrow(RangeError);
    expect(() => studyWindow(settings, { first: 1, last: 2 }, config)).toThrow(RangeError);
  });
});
