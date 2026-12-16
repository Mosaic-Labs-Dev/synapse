// One simulated student studying until the exam under one rule (ADR-0055).
// The selector sees only answers and times; the true student is hidden.

import {
  breakBeatsContinuing,
  chanceCorrect,
  expectedMinutesBeforeExam,
  focusAfterRest,
  focusAfterWork,
  focusEffects,
  hopsFrom,
  scoreCandidates,
  stopSuggestion,
  updateAbilityWith,
  worthOfAMinute,
  type Candidate,
  type CourseItem,
  type FocusSettings,
  type ItemBelief,
  type PickContext,
  type PracticeFormat,
  type SelectorSettings,
  type StudyTimeForecast,
} from "@synapse/core";
import { choose, optionsFor, type Policy } from "./policies.js";
import { mixSeed, normal, seeded } from "./random.js";
import { trueExpectedMarks, type TrueStudent } from "./students.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export type BreakRule = "fixed" | "focus-model" | "none";

/** One answer's hypothetical evidence: a score in [0, 1] for one item. */
export interface ProbeUpdate {
  itemId: string;
  score: number;
}

/**
 * What a probe sees at each pick (#493). `nextPick` applies hypothetical
 * evidence to a copy of the selector's beliefs and returns the pick that would
 * follow, drawing samples from `random`. It never changes the run.
 */
export interface PickProbe {
  pick: Candidate;
  /** Every scored candidate at this pick, best first, scored with a fixed draw. */
  candidates: readonly Candidate[];
  nextPick(updates: readonly ProbeUpdate[], random: () => number): Candidate | undefined;
}

export interface RunConfig {
  policy: Policy;
  /** Only changes full-v1 projections. Other policies keep their own options. */
  v1Retention?: number;
  breaks: BreakRule;
  /** Whether the student stops when the app suggests it (ADR-0054). */
  followStopRule: boolean;
  /**
   * End each session on a win (ADR-0005): if the last answer was wrong, ask
   * one more question, the one the student is most likely to get right.
   */
  endOnWin: boolean;
  start: Date;
  examDate: Date;
  /** The course as the selector sees it: extracted links, estimated marks and difficulty. */
  mapItems: readonly CourseItem[];
  /** The marks on the real exam, for scoring. */
  examMarks: ReadonlyMap<string, number>;
  settings: SelectorSettings;
  focus: FocusSettings;
  forecast: StudyTimeForecast;
  /** Starting uncertainty (B1). */
  startingUncertainty: number;
  seed: number;
  /** Mark totals to report minutes-to-reach for. */
  targets: readonly number[];
  /** Called at each regular pick, before the student answers. Leaves the run unchanged. */
  probe?: (probe: PickProbe) => void;
}

export interface RunResult {
  examMarks: number;
  /** Expected marks 30 days after the exam, reported only. */
  marksAfter30Days: number;
  minutesStudied: number;
  /** Minutes until expected exam marks first reached each target, or null. */
  minutesToTarget: (number | null)[];
  sessions: number;
  sessionsEndingOnWin: number;
  questions: number;
  lessons: number;
  reviews: number;
  /** Mean map hops between consecutive questions in a session. */
  meanHops: number;
  breaksTaken: number;
  stopsSuggested: number;
  /** Mean |predicted − true| chance right, a calibration check. */
  calibrationError: number;
}

/** Runs one student under one rule. The student object is copied, not changed. */
export function runStudent(original: TrueStudent, config: RunConfig): RunResult {
  const student = cloneStudent(original);
  const p = student.params;
  const s = config.settings;
  const options = optionsFor(config.policy, config.v1Retention);
  const items = new Map(config.mapItems.map((i) => [i.id, i]));
  const beliefs = new Map<string, ItemBelief>(
    config.mapItems.map((i) => [
      i.id,
      { ability: { mean: 0, uncertainty: config.startingUncertainty }, taught: false },
    ]),
  );
  let logSpeed = { mean: 0, variance: 0.25 };

  // Separate streams: the day's minutes are the same for every rule.
  const dayRandom = seeded(mixSeed(config.seed, 1));
  const answerRandom = seeded(mixSeed(config.seed, 2));
  const pickRandom = seeded(mixSeed(config.seed, 3));

  const result: RunResult = {
    examMarks: 0,
    marksAfter30Days: 0,
    minutesStudied: 0,
    minutesToTarget: config.targets.map(() => null),
    sessions: 0,
    sessionsEndingOnWin: 0,
    questions: 0,
    lessons: 0,
    reviews: 0,
    meanHops: 0,
    breaksTaken: 0,
    stopsSuggested: 0,
    calibrationError: 0,
  };
  let hopCount = 0;
  let hopTotal = 0;
  let calibrationTotal = 0;

  const totalDays = Math.round((config.examDate.getTime() - config.start.getTime()) / MS_PER_DAY);
  for (let day = 0; day < totalDays; day++) {
    const dayStart = new Date(config.start.getTime() + day * MS_PER_DAY);
    const daysToExam = totalDays - day;
    const skip = dayRandom() < p.skipChance;
    const ramp = 1 + config.forecast.ramp.size * Math.exp(-daysToExam / config.forecast.ramp.days);
    const available = p.minutesPerDay * ramp * Math.exp(normal(dayRandom, 0, 0.3));
    if (skip) continue;

    // Nightly: the worth of a minute for today (A7).
    const nightly = context(dayStart, undefined, 1);
    const worth = worthOfAMinute(
      scoreCandidates(nightly),
      expectedMinutesBeforeExam(dayStart, config.examDate, config.forecast),
    );

    let used = 0;
    let workSinceBreak = 0;
    let trueFocus = 1;
    let believedFocus = 1;
    let previous: string | undefined;
    let lastCorrect = false;
    let asked = 0;

    while (used < available) {
      // Breaks (ADR-0060).
      const wantBreak =
        config.breaks === "fixed"
          ? workSinceBreak >= config.focus.defaultStretch.work
          : config.breaks === "focus-model"
            ? workSinceBreak > 0 && breakBeatsContinuing(believedFocus, config.focus)
            : false;
      if (wantBreak) {
        const rest = config.focus.defaultStretch.rest;
        used += rest;
        trueFocus = focusAfterRest(trueFocus, rest, p.focus);
        believedFocus = focusAfterRest(believedFocus, rest, config.focus);
        workSinceBreak = 0;
        result.breaksTaken++;
        continue;
      }

      const now = new Date(dayStart.getTime() + (9 * 60 + used) * MINUTE);
      const ctx = context(now, previous, believedFocus);
      const pick = choose(config.policy, ctx);
      if (!pick) break;
      if (config.probe) {
        const focus = believedFocus;
        config.probe({
          pick,
          candidates: scoreCandidates({ ...ctx, random: seeded(0) }),
          nextPick(updates, random) {
            const after = new Map(beliefs);
            for (const { itemId, score } of updates) {
              const own = itemId === pick.itemId;
              const lesson = own ? pick.lessonFormat : undefined;
              const format = own ? pick.questionFormat : "worded";
              after.set(itemId, updatedBelief(itemId, lesson, format, score, now, after));
            }
            return choose(config.policy, { ...context(now, pick.itemId, focus, after), random });
          },
        });
      }

      if (stopSuggestion(pick.score, worth, 1, config.focus) === "below-worth-of-a-minute") {
        result.stopsSuggested++;
        if (config.followStopRule && asked > 0) break;
      }

      if (previous !== undefined) {
        const hops = hopsFrom(previous, items, s.hopCap).get(pick.itemId) ?? s.hopCap;
        hopTotal += hops;
        hopCount++;
      }
      const outcome = answer(pick, now, trueFocus, previous);
      calibrationTotal += Math.abs(pick.chanceRightNow - outcome.trueChance);
      used += outcome.minutes;
      workSinceBreak += outcome.minutes;
      trueFocus = focusAfterWork(trueFocus, outcome.minutes, p.focus);
      believedFocus = focusAfterWork(believedFocus, outcome.minutes, config.focus);
      learnFromAnswer(pick, outcome, now);
      previous = pick.itemId;
      lastCorrect = outcome.correct;
      asked++;
      result.questions++;
      if (pick.lessonFormat) result.lessons++;
      if (beliefs.get(pick.itemId)!.memory && !pick.lessonFormat) result.reviews++;
    }

    if (config.endOnWin && asked > 0 && !lastCorrect) {
      const now = new Date(dayStart.getTime() + (9 * 60 + used) * MINUTE);
      const easiest = scoreCandidates(context(now, previous, believedFocus))
        .filter((c) => !c.lessonFormat)
        .sort((a, b) => b.chanceRightNow - a.chanceRightNow)[0];
      if (easiest) {
        const outcome = answer(easiest, now, trueFocus, previous);
        calibrationTotal += Math.abs(easiest.chanceRightNow - outcome.trueChance);
        used += outcome.minutes;
        learnFromAnswer(easiest, outcome, now);
        lastCorrect = outcome.correct;
        result.questions++;
        if (beliefs.get(easiest.itemId)!.memory) result.reviews++;
      }
    }

    if (asked > 0) {
      result.sessions++;
      if (lastCorrect) result.sessionsEndingOnWin++;
    }
    result.minutesStudied += used;

    // Track expected exam marks as study time accumulates.
    const marksNow = trueExpectedMarks(
      student,
      config.examMarks,
      config.examDate,
      s.discrimination,
    );
    config.targets.forEach((target, i) => {
      if (result.minutesToTarget[i] === null && marksNow >= target) {
        result.minutesToTarget[i] = result.minutesStudied;
      }
    });
  }

  result.examMarks = trueExpectedMarks(
    student,
    config.examMarks,
    config.examDate,
    s.discrimination,
  );
  result.marksAfter30Days = trueExpectedMarks(
    student,
    config.examMarks,
    new Date(config.examDate.getTime() + 30 * MS_PER_DAY),
    s.discrimination,
  );
  result.meanHops = hopCount > 0 ? hopTotal / hopCount : 0;
  result.calibrationError = result.questions > 0 ? calibrationTotal / result.questions : 0;
  return result;

  function context(
    now: Date,
    previous: string | undefined,
    focus: number,
    beliefMap: ReadonlyMap<string, ItemBelief> = beliefs,
  ): PickContext {
    const effects = focusEffects(focus, config.focus);
    return {
      now,
      examDate: config.examDate,
      items,
      beliefs: beliefMap,
      ...(previous ? { hopsFromPrevious: hopsFrom(previous, items, s.hopCap) } : {}),
      speedFactor: Math.exp(logSpeed.mean),
      focus: effects,
      settings: s,
      options,
      random: pickRandom,
    };
  }

  /** The hidden student answers; their ability and memory change. */
  function answer(pick: Candidate, now: Date, focus: number, previous: string | undefined) {
    const id = pick.itemId;
    const effects = focusEffects(focus, p.focus);
    const difficulty = student.difficulty.get(id)!;
    const guessing = pick.questionFormat === "multiple-choice" ? 0.25 : 0;
    const memory = student.memories.get(id);
    const recall = memory ? student.memory.recall(memory, now) : 1;
    const ability = (theta: number) =>
      chanceCorrect(theta, { difficulty, discrimination: s.discrimination, guessing });

    // A lesson first, if any (ADR-0065, ADR-0066).
    let minutes = 0;
    if (pick.lessonFormat) {
      const theta = student.theta.get(id)!;
      let gain: number;
      if (p.lessonTargetLogit !== undefined) {
        // Evidence world: a text lesson brings first-try odds up to the
        // student's post-instruction level (Koedinger et al. 2023). Students
        // already above it gain nothing, so expertise reversal falls out.
        const target = difficulty + p.lessonTargetLogit / s.discrimination;
        gain = Math.max(0, target - theta) * p.lessonGainMultiplier[pick.lessonFormat];
      } else {
        const before = ability(theta) * recall;
        const a = Math.exp(p.assistance.intercept - p.assistance.slope * before);
        gain = p.lessonGain * p.lessonGainMultiplier[pick.lessonFormat] * a;
      }
      student.theta.set(id, theta + gain * effects.gain);
      student.taught.add(id);
      minutes += s.lessonMinutes[pick.lessonFormat] * p.speed;
    }

    const prereq = practicePrerequisiteFactor(id, now);
    const trueChance = ability(student.theta.get(id)!) * recall * prereq * effects.accuracy;
    const correct = answerRandom() < trueChance;

    // Learning (ADR-0051): a learned item's memory changes; otherwise ability grows.
    if (memory) {
      student.memories.set(id, student.memory.review(memory, correct ? "good" : "again", now));
    } else {
      const gain =
        p.delta *
        p.questionGainMultiplier[pick.questionFormat] *
        (trueChance + (1 - trueChance) * p.wrongAnswerShare) *
        effects.gain;
      student.theta.set(id, student.theta.get(id)! + gain);
      if (correct) student.memories.set(id, student.memory.start(now));
    }

    // Time (ADR-0058, ADR-0065), with noise.
    const answerMinutes =
      s.questionMinutes[pick.questionFormat] *
      Math.exp(p.difficultySlope * difficulty) *
      p.speed *
      Math.exp(normal(answerRandom, 0, p.timeNoise));
    minutes += answerMinutes;
    if (!correct) minutes += s.reteachMinutes[pick.questionFormat] * p.speed;
    if (previous !== undefined) {
      const hops = Math.min(
        hopsFrom(previous, student.items, s.hopCap).get(id) ?? s.hopCap,
        s.hopCap,
      );
      minutes += hops * p.minutesPerHop;
    }
    return { correct, minutes, answerMinutes, trueChance };
  }

  /** Practice needs prerequisites too, but an unlearned one counts by ability alone. */
  function practicePrerequisiteFactor(id: string, now: Date): number {
    const item = student.items.get(id)!;
    let factor = 1;
    const groups = new Map<string, number>();
    for (const { itemId, anyOfGroup } of item.prerequisites) {
      const memory = student.memories.get(itemId);
      const ability = chanceCorrect(student.theta.get(itemId)!, {
        difficulty: student.difficulty.get(itemId)!,
        discrimination: s.discrimination,
        guessing: 0,
      });
      const chance = ability * (memory ? student.memory.recall(memory, now) : 1);
      if (anyOfGroup === undefined) factor *= chance;
      else groups.set(anyOfGroup, (groups.get(anyOfGroup) ?? 1) * (1 - chance));
    }
    for (const allFail of groups.values()) factor *= 1 - allFail;
    return factor;
  }

  /**
   * One item's belief after a score in [0, 1] (C69). Only a clear 1 or 0 is an
   * FSRS review; a partial score leaves memory alone (B24).
   */
  function updatedBelief(
    itemId: string,
    lessonFormat: Candidate["lessonFormat"],
    questionFormat: PracticeFormat,
    score: number,
    now: Date,
    from: ReadonlyMap<string, ItemBelief>,
  ): ItemBelief {
    const item = items.get(itemId)!;
    const belief = from.get(itemId)!;
    const guessing = questionFormat === "multiple-choice" ? 0.25 : 0;
    let ability = updateAbilityWith(
      belief.ability,
      { difficulty: item.difficulty, discrimination: s.discrimination, guessing },
      score,
    );
    let memory = belief.memory;
    if (memory) {
      if (score === 1 || score === 0) {
        memory = s.fsrs.review(memory, score === 1 ? "good" : "again", now, 0.9);
      }
    } else {
      // The selector's own model of learning: the expected gain it scored with.
      const chance = chanceCorrect(belief.ability.mean, {
        difficulty: item.difficulty,
        discrimination: s.discrimination,
        guessing: 0,
      });
      const gain = lessonFormat
        ? s.lessonGain *
          (options.formatGains ? s.lessonGainMultiplier[lessonFormat] : 1) *
          Math.exp(s.assistance.intercept - s.assistance.slope * chance)
        : s.delta *
          (options.formatGains ? s.questionGainMultiplier[questionFormat] : 1) *
          (chance + (1 - chance) * s.wrongAnswerShare);
      ability = { ...ability, mean: ability.mean + gain };
      // C43 (guess): an item counts as learned on its first correct answer.
      if (score === 1) memory = s.fsrs.review(undefined, "good", now, 0.9);
    }
    return {
      ability,
      taught: belief.taught || lessonFormat !== undefined,
      ...(memory ? { memory } : {}),
    };
  }

  /** The selector updates its beliefs from the answer alone (ADR-0071, ADR-0051, ADR-0058). */
  function learnFromAnswer(
    pick: Candidate,
    outcome: { correct: boolean; answerMinutes: number },
    now: Date,
  ) {
    const item = items.get(pick.itemId)!;
    beliefs.set(
      pick.itemId,
      updatedBelief(
        pick.itemId,
        pick.lessonFormat,
        pick.questionFormat,
        outcome.correct ? 1 : 0,
        now,
        beliefs,
      ),
    );

    // Speed factor (B10): normal update of log(actual / predicted), noise 0.3 (guess).
    const predicted =
      s.questionMinutes[pick.questionFormat] * Math.exp(s.difficultySlope * item.difficulty);
    const y = Math.log(outcome.answerMinutes / predicted);
    const noise = 0.09;
    const variance = 1 / (1 / logSpeed.variance + 1 / noise);
    logSpeed = { mean: variance * (logSpeed.mean / logSpeed.variance + y / noise), variance };
  }
}

function cloneStudent(student: TrueStudent): TrueStudent {
  return {
    ...student,
    theta: new Map(student.theta),
    memories: new Map(student.memories),
    taught: new Set(student.taught),
  };
}
