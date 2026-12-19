// Session planner (ADR-0045, ADR-0046, ADR-0054).
//
// Plans towards the student's goal date, or a rolling window when there is
// none. It learns how long the student usually studies on each weekday from
// their own past sessions (B13), and from that sets the expected study time
// before the exam and the worth of a minute (A7).
//
// The plan is internal. It is used to space reviews and set the worth of a
// minute, never shown as a target, a coverage warning or a marks forecast
// (ADR-0054). It is a pure function of its inputs, so it is redone after
// every session, each night, and whenever a date is added or changed.
//
// Days are UTC days, as in pacing.ts.

import type { Tunables } from "../tunables/tunables.js";
import { studyTimeFromTunables, worthOfAMinute, type StudyTimeForecast } from "./pacing.js";
import type { Candidate } from "./score.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_MINUTE = 60 * 1000;

/**
 * When the student expects the exam (ADR-0045, ADR-0046).
 * - `exact`: a confirmed date.
 * - `period`: a rough date as inclusive bounds, such as the whole stated
 *   month. Each remaining day is equally likely (C78, proposed in ADR-0112,
 *   pending review in #482).
 * - `none`: no date. The exam is taken as equally likely on any of the next
 *   H days (C44), which is ADR-0046's rolling-window objective.
 */
export type GoalDate =
  { kind: "exact"; date: Date } | { kind: "period"; first: Date; last: Date } | { kind: "none" };

/** A past study session. `endedAt` is null when it was never closed. */
export interface PastSession {
  startedAt: Date;
  endedAt: Date | null;
}

/** Sessions as the attempt store returns them (ISO strings). */
export function pastSessions(
  rows: readonly { startedAt: string; endedAt: string | null }[],
): PastSession[] {
  return rows.map((r) => ({
    startedAt: new Date(r.startedAt),
    endedAt: r.endedAt === null ? null : new Date(r.endedAt),
  }));
}

const dayNumber = (d: Date): number => Math.floor(d.getTime() / MS_PER_DAY);
const dayStart = (day: number): Date => new Date(day * MS_PER_DAY);

/**
 * The exam days still possible from `now`, each equally likely. An exact
 * date gives one day. A period gives its remaining days, from today on. No
 * date gives the next H days (C44). Returns an empty list when every day of
 * the goal has passed: the caller then plans as if there were no date and
 * should ask the student again (ADR-0112).
 */
export function possibleExamDays(now: Date, goal: GoalDate, windowDays: number): Date[] {
  const today = dayNumber(now);
  if (goal.kind === "exact") {
    return dayNumber(goal.date) >= today ? [goal.date] : [];
  }
  if (goal.kind === "period") {
    const days: Date[] = [];
    for (let d = Math.max(dayNumber(goal.first), today); d <= dayNumber(goal.last); d++) {
      days.push(dayStart(d));
    }
    return days;
  }
  return Array.from({ length: windowDays }, (_, i) => dayStart(today + i + 1));
}

/**
 * The mean of `valueOn` over the possible exam days. This is how an exam-day
 * quantity such as recall is scored without a single date (ADR-0046): with
 * no date it is the average over the window, which for falling recall is
 * above the recall at the window's end.
 */
export function averageOverExamDays(days: readonly Date[], valueOn: (day: Date) => number): number {
  if (days.length === 0) throw new Error("No possible exam days to average over");
  let total = 0;
  for (const day of days) total += valueOn(day);
  return total / days.length;
}

/**
 * The ramp factor for one study day (ADR-0054, C60 until B21 is fitted):
 * 1 + a × exp(−days to exam ÷ τ), averaged over the possible exam days that
 * fall after it. With no date there is no exam to ramp towards, so it is 1.
 */
function rampOn(day: number, examDays: readonly number[], forecast: StudyTimeForecast): number {
  const ahead = examDays.filter((e) => e > day);
  if (ahead.length === 0) return 1;
  let total = 0;
  for (const e of ahead) {
    total += 1 + forecast.ramp.size * Math.exp(-(e - day) / forecast.ramp.days);
  }
  return total / ahead.length;
}

/**
 * Learn the usual minutes per weekday (B13) from the student's own sessions.
 *
 * Every whole day from the first session to yesterday is observed. A day
 * with no session counts as 0 minutes, so skipped days lower the estimate
 * (ADR-0054). A day with a session that was never closed is left out: its
 * length is unknown, and counting it as skipped would bias the estimate
 * down. Today is left out because it is not over. Minutes count on the day
 * the session started.
 *
 * Each weekday's estimate is the mean of its observed days, divided by that
 * day's ramp factor so that the run-up to a known exam is not read as the
 * usual amount. A weekday with no observed days keeps the default from
 * `fallback` (the B13 guess).
 */
export function learnStudyTime(
  sessions: readonly PastSession[],
  now: Date,
  fallback: StudyTimeForecast,
  examDays: readonly Date[] = [],
): StudyTimeForecast {
  const today = dayNumber(now);
  const minutes = new Map<number, number>();
  const unknown = new Set<number>();
  let first = Infinity;
  for (const s of sessions) {
    const day = dayNumber(s.startedAt);
    if (day >= today) continue;
    first = Math.min(first, day);
    if (s.endedAt === null) {
      unknown.add(day);
      continue;
    }
    const length = Math.max(0, (s.endedAt.getTime() - s.startedAt.getTime()) / MS_PER_MINUTE);
    minutes.set(day, (minutes.get(day) ?? 0) + length);
  }

  const exams = examDays.map(dayNumber);
  const sums = new Array<number>(7).fill(0);
  const counts = new Array<number>(7).fill(0);
  for (let day = first; day < today; day++) {
    if (unknown.has(day)) continue;
    const weekday = dayStart(day).getUTCDay();
    sums[weekday]! += (minutes.get(day) ?? 0) / rampOn(day, exams, fallback);
    counts[weekday]! += 1;
  }

  return {
    ...fallback,
    minutesByWeekday: fallback.minutesByWeekday.map((guess, weekday) =>
      counts[weekday]! > 0 ? sums[weekday]! / counts[weekday]! : guess,
    ),
  };
}

/**
 * Expected study minutes before the exam (ADR-0054), averaged over the
 * possible exam days. For each exam day it counts whole days from tomorrow
 * up to the day before the exam, each at the usual minutes for its weekday
 * times the ramp towards that exam. With no date there is no ramp.
 */
export function expectedMinutesBeforeGoal(
  now: Date,
  examDays: readonly Date[],
  forecast: StudyTimeForecast,
  ramp: boolean,
): number {
  const today = dayNumber(now);
  return averageOverExamDays(examDays, (exam) => {
    const examDay = dayNumber(exam);
    let total = 0;
    for (let day = today + 1; day < examDay; day++) {
      const usual = forecast.minutesByWeekday[dayStart(day).getUTCDay()] ?? 0;
      total += usual * (ramp ? rampOn(day, [examDay], forecast) : 1);
    }
    return total;
  });
}

export interface PlanInput {
  now: Date;
  goal: GoalDate;
  /** The student's past sessions, from the attempt store. */
  sessions: readonly PastSession[];
  /** Scored candidates for the worth of a minute (A7). */
  candidates: readonly Candidate[];
  tunables: Tunables;
}

/**
 * The plan for today. Internal only (ADR-0054): it holds numbers for the
 * selector and the calendar, and nothing to show the student.
 */
export interface StudyPlan {
  /** The goal actually planned for. A goal whose days have all passed plans as `none`. */
  goal: GoalDate["kind"];
  /** The possible exam days, equally weighted. */
  examDays: Date[];
  /** Usual minutes per weekday, learnt from past sessions (B13). */
  forecast: StudyTimeForecast;
  /** Study minutes expected before the exam. */
  expectedMinutes: number;
  /** The worth of a minute today (A7). */
  worthOfAMinute: number;
}

/** Make today's plan (ADR-0054). Call again after each session, each night and when the date changes. */
export function planStudy(input: PlanInput): StudyPlan {
  const windowDays = input.tunables.number("C44");
  let goal = input.goal;
  let examDays = possibleExamDays(input.now, goal, windowDays);
  if (examDays.length === 0) {
    goal = { kind: "none" };
    examDays = possibleExamDays(input.now, goal, windowDays);
  }
  const dated = goal.kind !== "none";
  const forecast = learnStudyTime(
    input.sessions,
    input.now,
    studyTimeFromTunables(input.tunables),
    dated ? examDays : [],
  );
  const expectedMinutes = expectedMinutesBeforeGoal(input.now, examDays, forecast, dated);
  return {
    goal: goal.kind,
    examDays,
    forecast,
    expectedMinutes,
    worthOfAMinute: worthOfAMinute(input.candidates, expectedMinutes),
  };
}
