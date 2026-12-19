import { describe, expect, it } from "vitest";
import {
  averageOverExamDays,
  expectedMinutesBeforeExam,
  expectedMinutesBeforeGoal,
  Fsrs,
  learnStudyTime,
  loadTunables,
  pastSessions,
  planStudy,
  possibleExamDays,
  reviewFsrs,
  studyTimeFromTunables,
} from "../src/index.js";
import type { Candidate, PastSession, StudyTimeForecast } from "../src/index.js";

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
// Tuesday 1 December 2026, 09:00 UTC.
const NOW = new Date(Date.UTC(2026, 11, 1, 9));
const daysAgo = (n: number, hour = 18) => new Date(Date.UTC(2026, 11, 1 - n, hour));
const session = (start: Date, minutes: number | null): PastSession => ({
  startedAt: start,
  endedAt: minutes === null ? null : new Date(start.getTime() + minutes * MINUTE),
});
const flat = (minutes: number): StudyTimeForecast => ({
  minutesByWeekday: [minutes, minutes, minutes, minutes, minutes, minutes, minutes],
  ramp: { size: 0, days: 1 },
});
const cand = (itemId: string, score: number, minutes: number): Candidate => ({
  itemId,
  questionFormat: "worded",
  marksGained: score * minutes,
  minutes,
  score,
  chanceRightNow: 0.5,
});

describe("learning usual study time from past sessions (B13)", () => {
  it("keeps the default with no history", () => {
    expect(learnStudyTime([], NOW, flat(45)).minutesByWeekday).toEqual(flat(45).minutesByWeekday);
  });

  it("averages each weekday over observed days, counting skipped days as 0", () => {
    // Monday 30 November: 40 minutes. Monday 23 November: skipped.
    // First session is Sunday 22 November, so both Mondays are observed.
    const sessions = [
      session(daysAgo(9), 20),
      session(daysAgo(1), 30),
      session(daysAgo(1, 20), 10),
    ];
    const learnt = learnStudyTime(sessions, NOW, flat(45)).minutesByWeekday;
    expect(learnt[1]).toBeCloseTo(20); // (40 + 0) / 2
    expect(learnt[0]).toBeCloseTo(10); // Sundays: 20 then 0
    expect(learnt[2]).toBe(0); // Tuesday 24 November observed and skipped
  });

  it("leaves out a day with an unfinished session instead of counting it as skipped", () => {
    const finished = [session(daysAgo(8), 30)]; // Monday 23 November
    const unfinished = [...finished, session(daysAgo(1), null)]; // Monday 30 November
    const skipped = finished; // Monday 30 November observed with no session
    expect(learnStudyTime(unfinished, NOW, flat(45)).minutesByWeekday[1]).toBeCloseTo(30);
    expect(learnStudyTime(skipped, NOW, flat(45)).minutesByWeekday[1]).toBeCloseTo(15);
  });

  it("ignores today's sessions until the day is over", () => {
    const today = [session(new Date(NOW.getTime() - 60 * MINUTE), 50)];
    expect(learnStudyTime(today, NOW, flat(45)).minutesByWeekday).toEqual(
      flat(45).minutesByWeekday,
    );
  });

  it("reads the run-up to a known exam as the ramp, not the usual amount", () => {
    const ramped: StudyTimeForecast = { ...flat(45), ramp: { size: 1, days: 7 } };
    const sessions = [session(daysAgo(1), 60)];
    const exam = [new Date(NOW.getTime() + DAY)];
    const withExam = learnStudyTime(sessions, NOW, ramped, exam).minutesByWeekday[1]!;
    const without = learnStudyTime(sessions, NOW, ramped).minutesByWeekday[1]!;
    expect(without).toBeCloseTo(60);
    expect(withExam).toBeCloseTo(60 / (1 + Math.exp(-2 / 7)));
  });

  it("reads sessions from the attempt store's rows", () => {
    expect(pastSessions([{ startedAt: "2026-11-30T18:00:00.000Z", endedAt: null }])).toEqual([
      { startedAt: new Date("2026-11-30T18:00:00.000Z"), endedAt: null },
    ]);
  });
});

describe("goal dates (ADR-0045, ADR-0046)", () => {
  it("an exact date is one day; a rough month is its remaining days; no date is the window", () => {
    const exam = new Date(Date.UTC(2027, 3, 22));
    expect(possibleExamDays(NOW, { kind: "exact", date: exam }, 90)).toEqual([exam]);
    const april = possibleExamDays(
      NOW,
      {
        kind: "period",
        first: new Date(Date.UTC(2027, 3, 1)),
        last: new Date(Date.UTC(2027, 3, 30)),
      },
      90,
    );
    expect(april).toHaveLength(30);
    const window = possibleExamDays(NOW, { kind: "none" }, 90);
    expect(window).toHaveLength(90);
    expect(window[0]).toEqual(new Date(Date.UTC(2026, 11, 2)));
  });

  it("drops the days of a rough period that have passed", () => {
    const days = possibleExamDays(
      NOW,
      {
        kind: "period",
        first: new Date(Date.UTC(2026, 10, 25)),
        last: new Date(Date.UTC(2026, 11, 5)),
      },
      90,
    );
    expect(days[0]).toEqual(new Date(Date.UTC(2026, 11, 1)));
    expect(days).toHaveLength(5);
  });

  it("averages falling recall over the window, which is above the recall at its end", async () => {
    const tunables = await loadTunables();
    const fsrs = Fsrs.fromTunables(tunables);
    const state = reviewFsrs(undefined, "good", NOW, tunables);
    const window = possibleExamDays(NOW, { kind: "none" }, tunables.number("C44"));
    const average = averageOverExamDays(window, (d) => fsrs.recallAt(state, d));
    const end = fsrs.recallAt(state, window.at(-1)!);
    expect(average).toBeGreaterThan(end);
    expect(average).toBeLessThan(fsrs.recallAt(state, window[0]!));
  });

  it("matches the single-date forecast for an exact date", async () => {
    const forecast = studyTimeFromTunables(await loadTunables());
    const exam = new Date(NOW.getTime() + 10 * DAY);
    expect(expectedMinutesBeforeGoal(NOW, [exam], forecast, true)).toBeCloseTo(
      expectedMinutesBeforeExam(NOW, exam, forecast),
    );
  });
});

describe("the plan (ADR-0054)", () => {
  it("replans when a date is added and when sessions are recorded", async () => {
    const tunables = await loadTunables();
    const candidates = Array.from({ length: 400 }, (_, i) => cand(`i${i}`, 1 - i / 400, 10));
    const base = { now: NOW, sessions: [], candidates, tunables };
    const undated = planStudy({ ...base, goal: { kind: "none" } });
    const dated = planStudy({
      ...base,
      goal: { kind: "exact", date: new Date(NOW.getTime() + 14 * DAY) },
    });
    expect(undated.goal).toBe("none");
    expect(dated.goal).toBe("exact");
    expect(dated.expectedMinutes).toBeLessThan(undated.expectedMinutes);
    expect(dated.worthOfAMinute).toBeGreaterThan(undated.worthOfAMinute);

    // A week of skipped days after one session lowers the expected time.
    const skipping = planStudy({
      ...base,
      goal: { kind: "none" },
      sessions: [session(daysAgo(14), 30)],
    });
    expect(skipping.expectedMinutes).toBeLessThan(undated.expectedMinutes);
  });

  it("plans as if there were no date once every day of the goal has passed", async () => {
    const tunables = await loadTunables();
    const plan = planStudy({
      now: NOW,
      goal: { kind: "exact", date: new Date(NOW.getTime() - 3 * DAY) },
      sessions: [],
      candidates: [],
      tunables,
    });
    expect(plan.goal).toBe("none");
    expect(plan.examDays).toHaveLength(tunables.number("C44"));
  });

  it("keeps a shortfall internal: no warning, target or forecast for the student (#459)", async () => {
    const tunables = await loadTunables();
    // Far more material than the time expected, with and without a date.
    const candidates = Array.from({ length: 5000 }, (_, i) => cand(`i${i}`, 1 - i / 5000, 30));
    for (const goal of [
      { kind: "none" } as const,
      { kind: "exact", date: new Date(NOW.getTime() + 3 * DAY) } as const,
    ]) {
      const plan = planStudy({ now: NOW, goal, sessions: [], candidates, tunables });
      expect(plan.worthOfAMinute).toBeGreaterThan(0);
      expect(Object.keys(plan).sort()).toEqual(
        ["examDays", "expectedMinutes", "forecast", "goal", "worthOfAMinute"].sort(),
      );
      expect(JSON.stringify(plan)).not.toMatch(/warn|coverage|target|message|marks/i);
    }
  });
});
