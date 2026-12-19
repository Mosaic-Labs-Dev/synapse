// The session stop rule (ADR-0054): suggest stopping when the first of these
// happens:
//
//   1. the best available question scores below the day's worth of a minute (A7);
//   2. fatigue shows in the student's own accuracy and speed (B5, ADR-0060);
//   3. the focus model says a break gives more than carrying on (ADR-0060).
//
// These are suggestions, not limits. The rule never stops the session: the
// app shows the suggestion and the student decides. A student who carries on
// is not asked again for the same reason until that reason has cleared and
// come back.
//
// Pure functions over plain inputs, so the app and the simulator (ADR-0055)
// can run the same rule. Every value comes from the tunables file.

import type { Tunables } from "../tunables/tunables.js";
import {
  breakBeatsContinuing,
  expectedMinutesBeforeExam,
  focusSettingsFromTunables,
  studyTimeFromTunables,
  worthOfAMinute,
  type FocusSettings,
  type StudyTimeForecast,
} from "./pacing.js";
import type { Candidate } from "./score.js";

/** Why the app suggests stopping, in the order ADR-0054 checks them. */
export const STOP_REASONS = ["below-worth-of-a-minute", "fatigue", "break"] as const;
export type SessionStopReason = (typeof STOP_REASONS)[number];

/** How fatigue is read from the student's answers (B5, C50, C51). */
export interface FatigueSettings {
  /** How many of the latest answers to look at (C51). */
  window: number;
  /** An answer is disengaged when |z| of its log time exceeds this (C50)... */
  disengagedTimeZ: number;
  /** ...and accuracy over the window is below this (C50). */
  disengagedAccuracy: number;
}

export interface StopRuleSettings {
  focus: FocusSettings;
  /** Expected study time (B13), with the default ramp (C60) until B21 is fitted. */
  studyTime: StudyTimeForecast;
  fatigue: FatigueSettings;
}

export function stopRuleSettingsFromTunables(tunables: Tunables): StopRuleSettings {
  const [disengagedTimeZ, disengagedAccuracy] = tunables.get<number[]>("C50");
  return {
    focus: focusSettingsFromTunables(tunables),
    studyTime: studyTimeFromTunables(tunables),
    fatigue: {
      window: tunables.number("C51"),
      disengagedTimeZ: disengagedTimeZ!,
      disengagedAccuracy: disengagedAccuracy!,
    },
  };
}

/** One answer in the current session, with what the model expected. */
export interface AnsweredQuestion {
  correct: boolean;
  /** Predicted chance of a correct answer when it was asked. */
  predictedChance: number;
  /** Minutes the answer took. */
  minutes: number;
  /** Expected minutes for the question (ADR-0058). */
  predictedMinutes: number;
}

/** The student's own baseline of log answer time, for disengaged answers (C50). */
export interface LogTimeBaseline {
  mean: number;
  sd: number;
}

/**
 * Whether fatigue shows in the latest answers (B5, ADR-0060). Looks at the
 * last `window` answers (C51), and needs a full window. Accuracy must be below
 * the model's prediction, and agree with a second signal: answers slower than
 * predicted, or a disengaged answer (C50). Requiring both lowers false alarms
 * when the student model, not focus, is wrong (ADR-0060, Consequences).
 */
export function fatigueShows(
  answers: readonly AnsweredQuestion[],
  settings: FatigueSettings,
  baseline?: LogTimeBaseline,
): boolean {
  if (answers.length < settings.window) return false;
  const recent = answers.slice(-settings.window);
  const correct = recent.filter((a) => a.correct).length;
  const expectedCorrect = sum(recent.map((a) => a.predictedChance));
  if (correct >= expectedCorrect) return false;

  const slowing = sum(recent.map((a) => a.minutes)) > sum(recent.map((a) => a.predictedMinutes));
  return slowing || anyDisengaged(recent, correct / recent.length, settings, baseline);
}

function anyDisengaged(
  recent: readonly AnsweredQuestion[],
  accuracy: number,
  settings: FatigueSettings,
  baseline: LogTimeBaseline | undefined,
): boolean {
  if (!baseline || !(baseline.sd > 0)) return false;
  if (accuracy >= settings.disengagedAccuracy) return false;
  return recent.some((a) => {
    if (!(a.minutes > 0)) return false;
    const z = (Math.log(a.minutes) - baseline.mean) / baseline.sd;
    return Math.abs(z) > settings.disengagedTimeZ;
  });
}

function sum(values: readonly number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

/**
 * The day's worth of a minute (A7): the score of the last question that fits
 * in the study time expected before the exam (B13, with the ramp C60 until B21
 * is fitted). It is set from the plan, once a day, from every candidate on
 * offer then, and the session compares the best remaining question against it.
 */
export function dayWorthOfAMinute(
  candidates: readonly Candidate[],
  now: Date,
  examDate: Date,
  studyTime: StudyTimeForecast,
): number {
  return worthOfAMinute(candidates, expectedMinutesBeforeExam(now, examDate, studyTime));
}

/** What the stop rule looks at after each answer. */
export interface StopRuleInputs {
  /** The best score among the questions on offer now (ADR-0051). */
  bestScore: number;
  /**
   * The day's worth of a minute (A7), from `dayWorthOfAMinute`. Without an
   * exam date there is none, and reason 1 is skipped.
   */
  worthOfAMinute?: number;
  /** The selector's current belief about focus, 0 to 1 (ADR-0060). */
  focus: number;
  /** Answers so far in this session, oldest first. */
  answers: readonly AnsweredQuestion[];
  baseline?: LogTimeBaseline;
}

/** Reasons the student has already carried on past, in this session. */
export interface StopRuleState {
  carriedOnPast: readonly SessionStopReason[];
}

export const START_OF_SESSION: StopRuleState = { carriedOnPast: [] };

export interface StopRuleResult {
  /** The suggestion to show now, or null. */
  suggestion: SessionStopReason | null;
  /** Every reason that holds now, whether or not it is shown. */
  holding: SessionStopReason[];
  /** State to pass to the next check. */
  state: StopRuleState;
}

/** Which of the three reasons hold now, in ADR-0054's order. */
export function stopReasonsHolding(
  inputs: StopRuleInputs,
  settings: StopRuleSettings,
): SessionStopReason[] {
  const holding: SessionStopReason[] = [];
  if (inputs.worthOfAMinute !== undefined && inputs.bestScore < inputs.worthOfAMinute) {
    holding.push("below-worth-of-a-minute");
  }
  if (fatigueShows(inputs.answers, settings.fatigue, inputs.baseline)) holding.push("fatigue");
  if (breakBeatsContinuing(inputs.focus, settings.focus)) holding.push("break");

  return holding;
}

/**
 * Run the stop rule after an answer (ADR-0054). Suggests the first reason
 * that holds and that the student has not already carried on past. A reason
 * that stops holding is forgotten, so it can be suggested again if it returns.
 */
export function checkSessionStop(
  inputs: StopRuleInputs,
  settings: StopRuleSettings,
  state: StopRuleState = START_OF_SESSION,
): StopRuleResult {
  const holding = stopReasonsHolding(inputs, settings);
  const carriedOnPast = state.carriedOnPast.filter((r) => holding.includes(r));
  const suggestion = holding.find((r) => !carriedOnPast.includes(r)) ?? null;
  return { suggestion, holding, state: { carriedOnPast } };
}

/**
 * The student chose to keep going after a suggestion. The session goes on as
 * before; the same reason is not suggested again while it still holds.
 */
export function carryOn(state: StopRuleState, reason: SessionStopReason): StopRuleState {
  if (state.carriedOnPast.includes(reason)) return state;
  return { carriedOnPast: [...state.carriedOnPast, reason] };
}
