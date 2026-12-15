import { describe, expect, it } from "vitest";
import {
  breakBeatsContinuing,
  expectedMinutesBeforeExam,
  focusAfterRest,
  focusAfterWork,
  focusEffects,
  focusSettingsFromTunables,
  loadTunables,
  stopSuggestion,
  studyTimeFromTunables,
  worthOfAMinute,
} from "../src/index.js";
import type { Candidate } from "../src/index.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(Date.UTC(2026, 11, 1, 9));

const cand = (itemId: string, score: number, minutes: number): Candidate => ({
  itemId,
  questionFormat: "worded",
  marksGained: score * minutes,
  minutes,
  score,
  chanceRightNow: 0.5,
});

describe("focus model (ADR-0060)", () => {
  it("falls while working and recovers in a break", async () => {
    const s = focusSettingsFromTunables(await loadTunables());
    const tired = focusAfterWork(1, 28, s);
    expect(tired).toBeCloseTo(0.756, 3);
    expect(focusAfterRest(tired, 10, s)).toBeGreaterThan(0.95);
    expect(focusEffects(1, s)).toEqual({ gain: 1, accuracy: 1 });
    expect(focusEffects(tired, s).gain).toBeLessThan(focusEffects(tired, s).accuracy);
  });

  it("suggests a break only once focus has fallen", async () => {
    const s = focusSettingsFromTunables(await loadTunables());
    expect(breakBeatsContinuing(1, s)).toBe(false);
    expect(breakBeatsContinuing(focusAfterWork(1, 60, s), s)).toBe(true);
  });
});

describe("study time and the worth of a minute (ADR-0054)", () => {
  it("counts usual minutes with a ramp before the exam", async () => {
    const forecast = studyTimeFromTunables(await loadTunables());
    const flat = { ...forecast, ramp: { size: 0, days: 7 } };
    const exam = new Date(NOW.getTime() + 11 * DAY);
    expect(expectedMinutesBeforeExam(NOW, exam, flat)).toBe(45 * 10);
    expect(expectedMinutesBeforeExam(NOW, exam, forecast)).toBeGreaterThan(45 * 10);
    expect(expectedMinutesBeforeExam(NOW, new Date(NOW.getTime() + DAY), forecast)).toBe(0);
  });

  it("is the score of the last question that fits", () => {
    const candidates = [
      cand("a", 0.3, 10),
      cand("a", 0.1, 5),
      cand("b", 0.2, 10),
      cand("c", 0.05, 10),
    ];
    expect(worthOfAMinute(candidates, 15)).toBe(0.2);
    expect(worthOfAMinute(candidates, 1000)).toBe(0);
  });

  it("suggests stopping below the worth of a minute, or a break when tired", async () => {
    const s = focusSettingsFromTunables(await loadTunables());
    expect(stopSuggestion(0.1, 0.2, 1, s)).toBe("below-worth-of-a-minute");
    expect(stopSuggestion(0.3, 0.2, 1, s)).toBeNull();
    expect(stopSuggestion(0.3, 0.2, 0.3, s)).toBe("break");
  });
});
