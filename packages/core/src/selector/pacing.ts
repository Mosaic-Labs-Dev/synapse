// Pacing: focus and breaks (ADR-0060), expected study time before the exam
// and the worth of a minute, and when to suggest stopping (ADR-0054).
//
// Pure functions, shared by the app and the simulator (ADR-0055).

import type { Tunables } from "../tunables/tunables.js";
import type { Candidate } from "./score.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The focus model's settings (ADR-0060). */
export interface FocusSettings {
  /** Minutes for focus to fall to 1/e while working (B14). */
  workTimeConstant: number;
  /** Minutes for the lost focus to recover by 1 - 1/e during a break (B15). */
  restTimeConstant: number;
  /** How much lost focus lowers the learning gain and the chance right (B16). */
  effect: { gain: number; accuracy: number };
  /** Default pattern before fitting (C52): minutes of work, then of break. */
  defaultStretch: { work: number; rest: number };
}

export function focusSettingsFromTunables(tunables: Tunables): FocusSettings {
  const [gain, accuracy] = tunables.get<number[]>("B16");
  const [work, rest] = tunables.get<number[]>("C52");
  return {
    workTimeConstant: tunables.number("B14"),
    restTimeConstant: tunables.number("B15"),
    effect: { gain: gain!, accuracy: accuracy! },
    defaultStretch: { work: work!, rest: rest! },
  };
}

/** Focus after `minutes` of work, starting from `focus` (between 0 and 1). */
export function focusAfterWork(focus: number, minutes: number, s: FocusSettings): number {
  return focus * Math.exp(-minutes / s.workTimeConstant);
}

/** Focus after a break of `minutes`: recovers towards 1. */
export function focusAfterRest(focus: number, minutes: number, s: FocusSettings): number {
  return 1 - (1 - focus) * Math.exp(-minutes / s.restTimeConstant);
}

/** The multipliers the selector uses at a focus level (B16). 1 when fully focused. */
export function focusEffects(focus: number, s: FocusSettings): { gain: number; accuracy: number } {
  return {
    gain: 1 - s.effect.gain * (1 - focus),
    accuracy: 1 - s.effect.accuracy * (1 - focus),
  };
}

/**
 * Whether a break now gives more than carrying on (ADR-0060), comparing the
 * learning that fits in one default work stretch (C52), break minutes
 * included. Learning per minute is taken as proportional to the gain
 * multiplier, since the score scales with it.
 */
export function breakBeatsContinuing(focus: number, s: FocusSettings): boolean {
  const horizon = s.defaultStretch.work + s.defaultStretch.rest;
  const keepGoing = learningOver(focus, horizon, s);
  const rested = focusAfterRest(focus, s.defaultStretch.rest, s);
  const takeBreak = learningOver(rested, horizon - s.defaultStretch.rest, s);
  return takeBreak > keepGoing;
}

/** Sum of the gain multiplier over `minutes` of work, in one-minute steps. */
function learningOver(focus: number, minutes: number, s: FocusSettings): number {
  let total = 0;
  for (let t = 0; t < minutes; t++) {
    total += focusEffects(focusAfterWork(focus, t + 0.5, s), s).gain;
  }
  return total;
}

/** Expected study minutes per weekday (B13, Sunday first), and the ramp (C60, B21). */
export interface StudyTimeForecast {
  minutesByWeekday: readonly number[];
  ramp: { size: number; days: number };
}

export function studyTimeFromTunables(tunables: Tunables): StudyTimeForecast {
  const ramp = tunables.get<number[]>("C60");
  return {
    minutesByWeekday: tunables.get<number[]>("B13"),
    ramp: { size: ramp[0]!, days: ramp[1]! },
  };
}

/**
 * Expected study minutes from `from` until the exam (ADR-0054): each day's
 * usual minutes × (1 + a × exp(−days to exam ÷ τ)). Counts whole days from
 * tomorrow up to the day before the exam.
 */
export function expectedMinutesBeforeExam(
  from: Date,
  examDate: Date,
  forecast: StudyTimeForecast,
): number {
  let total = 0;
  const lastDay = Math.floor((examDate.getTime() - from.getTime()) / MS_PER_DAY);
  for (let d = 1; d < lastDay; d++) {
    const day = new Date(from.getTime() + d * MS_PER_DAY);
    const daysToExam = lastDay - d;
    const usual = forecast.minutesByWeekday[day.getUTCDay()] ?? 0;
    total += usual * (1 + forecast.ramp.size * Math.exp(-daysToExam / forecast.ramp.days));
  }
  return total;
}

/**
 * The worth of a minute (A7): the score of the last question that fits in the
 * study time expected before the exam. Uses each item's best candidate, best
 * first. If everything fits, it is 0: any positive score is worth the time.
 */
export function worthOfAMinute(candidates: readonly Candidate[], minutesAvailable: number): number {
  const bestPerItem = new Map<string, Candidate>();
  for (const c of candidates) {
    const current = bestPerItem.get(c.itemId);
    if (!current || c.score > current.score) bestPerItem.set(c.itemId, c);
  }
  const ranked = [...bestPerItem.values()].sort((a, b) => b.score - a.score);
  let used = 0;
  for (const c of ranked) {
    used += c.minutes;
    if (used >= minutesAvailable) return Math.max(c.score, 0);
  }
  return 0;
}

export type StopReason = "below-worth-of-a-minute" | "break" | null;

/**
 * Whether to suggest stopping or a break now (ADR-0054, ADR-0060). These are
 * suggestions; the student can carry on. The full rule, with fatigue read
 * from answers (B5) and carrying on, is `checkSessionStop` in stop-rule.ts.
 */
export function stopSuggestion(
  bestScore: number,
  worth: number,
  focus: number,
  s: FocusSettings,
): StopReason {
  if (bestScore < worth) return "below-worth-of-a-minute";
  if (breakBeatsContinuing(focus, s)) return "break";
  return null;
}
