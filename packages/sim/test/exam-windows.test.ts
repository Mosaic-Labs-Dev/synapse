import { loadTunables, settingsFromTunables } from "@vanilla/core";
import { describe, expect, it } from "vitest";
import {
  compareExamWindows,
  evaluateWindow,
  forecastWindow,
  studyWindow,
} from "../src/exam-windows.js";
import { mixSeed } from "../src/random.js";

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

  it("chooses a fresh item over a review after averaging both outcomes over both dates", () => {
    // Day 1, seed 20. Mean recalls over days 2 and 3 give these gains in marks.
    // Review 0: .743798 × (.946847 × .972420 + .053153 × .826039 − .895221) ≈ .05163.
    // Start 1: .058005 × .928170 ≈ .05384. Assuming success (.05742) or using
    // only day 3 (.05512 vs .05276) would wrongly repeat item 0.
    const run = studyWindow(
      settings,
      { first: 2, last: 3 },
      { ...config, seed: 20, items: 2, days: 2 },
    );
    expect(run.picks).toEqual([0, 1]);
  });

  it("probes the updated hidden memory after a successful review", () => {
    // Seed 460 draws .723028 below day 1 recall .946847. Day 2 is one day
    // after the successful review, so multiply ability by the new recall.
    const run = studyWindow(settings, 30, { ...config, items: 1, days: 2 });
    expect(run.marks[1]).toBeCloseTo(0.367845058 * 0.980794203, 8);
  });

  it("pools April calendar probes and counts practice only through the scheduled probe", () => {
    // Replay learners 0 and 6. Only the first starts all 30 items before 28 April.
    // Only the matched rows are checked, so only the matched model is run (#208).
    const rows = compareExamWindows(settings, [mixSeed(460, 0), mixSeed(460, 6)], ["matched"]);
    const row = rows.find(
      (r) => r.period === "month" && r.model === "matched" && r.policy === "calendar",
    );
    // Probe sums for each learner use 30 equal weights or ranks summing to 465.
    // The day 109 assessment excludes the final two April study slots.
    expect(row).toEqual({
      period: "month",
      model: "matched",
      policy: "calendar",
      uniform: expect.closeTo((456.333772457 + 455.129355129) / (2 * 30), 8),
      early: expect.closeTo((7049.047954321 + 7045.794272892) / (2 * 465), 8),
      late: expect.closeTo((7097.298991843 + 7063.215736106) / (2 * 465), 8),
      scheduled: expect.closeTo((15.30068563 + 15.233933311) / 2, 8),
      started: (30 + 29) / 2,
      firstStudyDay: (447 + 461) / (30 + 29),
      reviews: (79 + 80) / 2,
      meanGap: (1952 + 1750) / (79 + 80),
      minutes: 109 * settings.questionMinutes.worded,
    });
    expect(() => compareExamWindows(settings, [])).toThrow(RangeError);
    expect(() => compareExamWindows(settings, [mixSeed(460, 0)], [])).toThrow(RangeError);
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
