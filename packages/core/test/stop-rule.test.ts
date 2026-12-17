import { describe, expect, it } from "vitest";
import {
  START_OF_SESSION,
  carryOn,
  checkSessionStop,
  dayWorthOfAMinute,
  fatigueShows,
  focusAfterWork,
  loadTunables,
  stopRuleSettingsFromTunables,
  type AnsweredQuestion,
  type Candidate,
  type StopRuleInputs,
  type StopRuleSettings,
} from "../src/index.js";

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

const answer = (correct: boolean, minutes: number, predictedMinutes = 2): AnsweredQuestion => ({
  correct,
  predictedChance: 0.7,
  minutes,
  predictedMinutes,
});

async function settings(): Promise<StopRuleSettings> {
  return stopRuleSettingsFromTunables(await loadTunables());
}

/** Fresh, accurate, with plenty of good questions and no exam pressure. */
function calm(s: StopRuleSettings): StopRuleInputs {
  return {
    bestScore: 0.3,
    focus: 1,
    answers: Array.from({ length: s.fatigue.window }, () => answer(true, 2)),
  };
}

describe("stop rule settings", () => {
  it("reads every value from the tunables file", async () => {
    const t = await loadTunables();
    const s = stopRuleSettingsFromTunables(t);
    expect(s.fatigue.window).toBe(t.number("C51"));
    expect([s.fatigue.disengagedTimeZ, s.fatigue.disengagedAccuracy]).toEqual(t.get("C50"));
    expect(s.studyTime.minutesByWeekday).toEqual(t.get("B13"));
    expect([s.studyTime.ramp.size, s.studyTime.ramp.days]).toEqual(t.get("C60"));
    expect(s.focus.workTimeConstant).toBe(t.number("B14"));
  });
});

describe("fatigue from the student's own answers (B5)", () => {
  it("needs a full window of answers", async () => {
    const s = await settings();
    const few = Array.from({ length: s.fatigue.window - 1 }, () => answer(false, 5));
    expect(fatigueShows(few, s.fatigue)).toBe(false);
  });

  it("shows when accuracy is below prediction and answers are slower than predicted", async () => {
    const s = await settings();
    const slowMisses = Array.from({ length: s.fatigue.window }, () => answer(false, 4));
    expect(fatigueShows(slowMisses, s.fatigue)).toBe(true);
  });

  it("does not show on misses alone, at the predicted speed", async () => {
    const s = await settings();
    const misses = Array.from({ length: s.fatigue.window }, () => answer(false, 2));
    expect(fatigueShows(misses, s.fatigue)).toBe(false);
  });

  it("does not show when the student is slow but as accurate as predicted", async () => {
    const s = await settings();
    const slowHits = Array.from({ length: s.fatigue.window }, () => answer(true, 4));
    expect(fatigueShows(slowHits, s.fatigue)).toBe(false);
  });

  it("shows on misses with a disengaged answer far from the student's baseline (C50)", async () => {
    const s = await settings();
    const baseline = { mean: Math.log(2), sd: 0.2 };
    const fast = 2 * Math.exp(-(s.fatigue.disengagedTimeZ + 1) * baseline.sd);
    const answers = [
      ...Array.from({ length: s.fatigue.window - 1 }, () => answer(false, 2)),
      answer(false, fast),
    ];
    expect(fatigueShows(answers, s.fatigue)).toBe(false);
    expect(fatigueShows(answers, s.fatigue, baseline)).toBe(true);
  });

  it("only looks at the latest window", async () => {
    const s = await settings();
    const answers = [
      ...Array.from({ length: s.fatigue.window }, () => answer(false, 5)),
      ...Array.from({ length: s.fatigue.window }, () => answer(true, 2)),
    ];
    expect(fatigueShows(answers, s.fatigue)).toBe(false);
  });
});

describe("session stop rule (ADR-0054)", () => {
  it("suggests nothing when fresh, accurate and questions are worth the time", async () => {
    const s = await settings();
    expect(checkSessionStop(calm(s), s).suggestion).toBeNull();
    expect(checkSessionStop({ ...calm(s), worthOfAMinute: 0.2 }, s).suggestion).toBeNull();
  });

  it("sets the day's worth of a minute from the study time before the exam (A7)", async () => {
    const s = await settings();
    const plan = Array.from({ length: 400 }, (_, i) => cand(`i${i}`, 1 - i / 400, 2));
    const soon = dayWorthOfAMinute(plan, NOW, new Date(NOW.getTime() + 3 * DAY), s.studyTime);
    const later = dayWorthOfAMinute(plan, NOW, new Date(NOW.getTime() + 6 * DAY), s.studyTime);
    expect(soon).toBeGreaterThan(0);
    expect(soon).toBeLessThan(1);
    // Minutes get scarcer as the exam nears, so the bar rises.
    expect(soon).toBeGreaterThan(later);
  });

  it("suggests stopping when the best question is below the day's worth of a minute", async () => {
    const s = await settings();
    const plan = Array.from({ length: 400 }, (_, i) => cand(`i${i}`, 1 - i / 400, 2));
    const worth = dayWorthOfAMinute(plan, NOW, new Date(NOW.getTime() + 3 * DAY), s.studyTime);
    const above = checkSessionStop({ ...calm(s), bestScore: worth, worthOfAMinute: worth }, s);
    expect(above.suggestion).toBeNull();
    const below = checkSessionStop({ ...calm(s), bestScore: worth / 2, worthOfAMinute: worth }, s);
    expect(below.suggestion).toBe("below-worth-of-a-minute");
  });

  it("skips the worth of a minute without an exam date", async () => {
    const s = await settings();
    const result = checkSessionStop({ ...calm(s), bestScore: 0 }, s);
    expect(result.holding).not.toContain("below-worth-of-a-minute");
  });

  it("orders the reasons as ADR-0054 lists them", async () => {
    const s = await settings();
    const tired = {
      ...calm(s),
      focus: focusAfterWork(1, 120, s.focus),
      answers: Array.from({ length: s.fatigue.window }, () => answer(false, 4)),
    };
    const result = checkSessionStop({ ...tired, bestScore: 0, worthOfAMinute: 0.1 }, s);
    expect(result.holding).toEqual(["below-worth-of-a-minute", "fatigue", "break"]);
    expect(result.suggestion).toBe("below-worth-of-a-minute");
    expect(checkSessionStop(tired, s).suggestion).toBe("fatigue");
  });

  it("suggests a break when the focus model favours one", async () => {
    const s = await settings();
    const result = checkSessionStop({ ...calm(s), focus: focusAfterWork(1, 120, s.focus) }, s);
    expect(result.suggestion).toBe("break");
  });

  it("lets the student carry on, and does not repeat the same suggestion", async () => {
    const s = await settings();
    const tired = {
      ...calm(s),
      answers: Array.from({ length: s.fatigue.window }, () => answer(false, 4)),
    };
    const first = checkSessionStop(tired, s, START_OF_SESSION);
    expect(first.suggestion).toBe("fatigue");

    const state = carryOn(first.state, "fatigue");
    const next = checkSessionStop(tired, s, state);
    // The rule is a suggestion, not a limit: the session goes on, and the
    // same suggestion is not shown again while the reason still holds.
    expect(next.suggestion).toBeNull();
    expect(next.holding).toEqual(["fatigue"]);

    // A later reason is still suggested.
    const alsoUnfocused = { ...tired, focus: focusAfterWork(1, 120, s.focus) };
    expect(checkSessionStop(alsoUnfocused, s, state).suggestion).toBe("break");
  });

  it("suggests a reason again once it has cleared and come back", async () => {
    const s = await settings();
    const tiredAnswers = Array.from({ length: s.fatigue.window }, () => answer(false, 4));
    const tired = { ...calm(s), answers: tiredAnswers };
    let state = carryOn(checkSessionStop(tired, s).state, "fatigue");

    state = checkSessionStop(calm(s), s, state).state;
    expect(state.carriedOnPast).toEqual([]);
    expect(checkSessionStop(tired, s, state).suggestion).toBe("fatigue");
  });
});
