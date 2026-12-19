// Hidden "true" students (ADR-0055, C41). The selector never sees these
// values; it only sees answers and times. Every number here is a guess about
// how students might differ from what the selector assumes, and is marked so.

import {
  chanceCorrect,
  Fsrs,
  type CourseItem,
  type FocusSettings,
  type FsrsState,
  type Grade,
  type LessonFormat,
  type PracticeFormat,
  type SelectorSettings,
} from "@vanilla/core";
import type { ParsedLink } from "./course.js";
import { normal, uniform } from "./random.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const STUDENT_MODELS = [
  "matched",
  "fast-forgetter",
  "slow-forgetter",
  "power-law-memory",
  "wrong-prerequisites",
  "different-learner",
] as const;
export type StudentModel = (typeof STUDENT_MODELS)[number];

/**
 * Which set of true-world values to use.
 * - "run-001": the guesses used in simulator run 001 (docs/evidence), kept to reproduce it.
 * - "evidence": values set from published data where it exists (issues #68 to #73,
 *   docs/evidence/simulator-run-002.md). Values with no data are marked unverified.
 */
export const WORLDS = ["evidence", "run-001"] as const;
export type World = (typeof WORLDS)[number];

/**
 * The evidence world's values, each with its source.
 */
export const EVIDENCE = {
  /**
   * First-try log-odds correct after a text lesson: about 65% (0.62 logits),
   * lower half near 55%, upper half near 75% (Koedinger et al. 2023,
   * doi:10.1073/pnas.2221311120). Student SD 0.7 logits: MATHia replication
   * intercept variances 0.32 to 0.81 (ERIC ED675636). Tutor steps, not
   * multi-step exam questions: the level for our questions is unverified.
   */
  lessonTargetLogit: { mean: 0.62, studentSd: 0.7 },
  /**
   * Learning per practice opportunity, logits: 0.09 median over 27 datasets
   * (Koedinger et al. 2023) to 0.48 (MATHia replication, ERIC ED675636).
   * Where this course sits is unknown, so each student draws log-uniformly
   * across the range.
   */
  deltaRange: [0.09, 0.48] as const,
  /**
   * Wrong answer with feedback teaches about as much as a right one:
   * Rowland 2014 (doi:10.1037/a0037559), feedback g = 0.73 regardless of
   * initial success. Exact per-trial share unverified.
   */
  wrongAnswerShare: 1,
  /**
   * Scenario assumption (C41, unverified). Run 002 treated a Spearman rank
   * correlation of about 0.65 (Kolesnikova et al., arXiv 2605.18562v1)
   * as Pearson. For unit variance and independent additive noise this gave
   * sqrt(1 / 0.65^2 - 1) ≈ 1.17. Rank agreement cannot calibrate logit error.
   * See docs/evidence/simulator-run-002-difficulty.md and #73.
   */
  difficultyNoise: 1.17,
  /**
   * SD of log answer time within an item: 1.45 to 1.96 in online-course data
   * (arXiv 1801.07618). The lower value is used; course data includes
   * off-task time.
   */
  timeNoise: 1.45,
  /**
   * SD of log answer time for a first answer on an item: 1.96, against 1.45
   * for a later one (Rushkin, Chuang & Tingley 2019,
   * doi:10.18608/jla.2019.63.10, via docs/research/308-pace-updates.md).
   * Course data includes off-task time: unverified for focused tutoring.
   * See docs/research/73-simulated-students.md.
   */
  firstTimeNoise: 1.96,
  /**
   * The answer-time multiplier exp(N(0, σ²)) has mean exp(σ²/2). In the
   * evidence world it is divided by that, so a spread sweep changes the
   * spread and not the mean time (docs/research/73-simulated-students.md).
   */
  holdTimeMean: true,
  /**
   * No published per-minute fatigue values (#72); microbreaks show no
   * significant performance gain (Albulescu et al. 2022). The truth has no
   * fatigue; fatigue is a sweep.
   */
  fatigue: false,
  /**
   * Forgetting rates for the fast- and slow-forgetter models (#176, C104):
   * time runs this many times as fast for FSRS-6. Per-user FSRS-6 fits on
   * 9,999 Anki users (open-spaced-repetition/srs-benchmark 57c0b07,
   * result/FSRS-6-short.jsonl) put the first-review stability after Good
   * (w2) at 1.292 days at the 25th percentile and 8.496 at the 75th, against
   * 2.3065 in our defaults (B6). 2.3065 / 1.292 ≈ 1.79 and
   * 2.3065 / 8.496 ≈ 0.27. Flashcard users, not exam study; scaling time
   * matches a user's w2 exactly but their other weights only approximately.
   * See docs/research/176-forgetting-truth.md.
   */
  forgetterRates: { fast: 1.79, slow: 0.27 },
  /**
   * ACT-R activation memory with activation-dependent decay (C105), as
   * fitted to 40 adults learning 104 Japanese-English pairs over two
   * sessions 1 or 7 days apart (Pavlik & Anderson, "An ACT-R model of the
   * spacing effect", Table 1). Vocabulary, not exam skills; unverified for
   * our material. See docs/research/176-forgetting-truth.md.
   */
  activationMemory: { a: 0.167, c: 0.232, threshold: -0.669, noise: 0.252, h: 0.031 },
};

/** How a true memory works. */
export interface TrueMemory {
  start(at: Date): MemoryState;
  review(state: MemoryState, grade: Grade, at: Date): MemoryState;
  recall(state: MemoryState, at: Date): number;
}
export type MemoryState = FsrsState | { reviews: number[]; decays?: number[] };

/**
 * FSRS-6 with time running `rate` times as fast: rate 2 forgets twice as
 * fast. Real dates are mapped to a virtual clock before FSRS sees them.
 */
export class ScaledFsrsMemory implements TrueMemory {
  constructor(
    private readonly fsrs: Fsrs,
    private readonly rate: number,
    private readonly origin: number,
  ) {}
  private virtual(at: Date): Date {
    return new Date(this.origin + (at.getTime() - this.origin) * this.rate);
  }
  start(at: Date): MemoryState {
    return this.fsrs.review(undefined, "good", this.virtual(at), 0.9);
  }
  review(state: MemoryState, grade: Grade, at: Date): MemoryState {
    return this.fsrs.review(state as FsrsState, grade, this.virtual(at), 0.9);
  }
  recall(state: MemoryState, at: Date): number {
    return this.fsrs.recallAt(state as FsrsState, this.virtual(at));
  }
}

/**
 * ACT-R base-level memory (Pavlik & Anderson 2005, simplified): every
 * practice adds a trace that decays as a power of time. The values are
 * guesses chosen so one review gives about 0.9 recall a day later. Kept to
 * reproduce run 001; the evidence world uses ActivationMemory (#176).
 */
export class PowerLawMemory implements TrueMemory {
  constructor(
    private readonly decay = 0.3,
    private readonly threshold = -0.88,
    private readonly noise = 0.4,
  ) {}
  start(at: Date): MemoryState {
    return { reviews: [at.getTime()] };
  }
  review(state: MemoryState, _grade: Grade, at: Date): MemoryState {
    return { reviews: [...(state as { reviews: number[] }).reviews, at.getTime()] };
  }
  recall(state: MemoryState, at: Date): number {
    let sum = 0;
    for (const t of (state as { reviews: number[] }).reviews) {
      const days = Math.max((at.getTime() - t) / MS_PER_DAY, 0.01);
      sum += days ** -this.decay;
    }
    const activation = Math.log(sum);
    return 1 / (1 + Math.exp((this.threshold - activation) / this.noise));
  }
}

/**
 * ACT-R memory with activation-dependent decay (Pavlik & Anderson): each
 * practice adds a trace whose decay d = c e^m + a depends on the activation m
 * when it was made, so massed practice decays faster. Activation is
 * m = ln Σ t^-d over traces, with t in seconds, and recall is
 * 1 / (1 + e^((threshold - m) / noise)). Time between sessions counts h times
 * as much as time within one, as in the source. The simulator holds one
 * session a day, so two moments on different days are in different sessions.
 */
export class ActivationMemory implements TrueMemory {
  constructor(
    private readonly p: typeof EVIDENCE.activationMemory,
    private readonly origin: number,
  ) {}
  private seconds(from: number, to: number): number {
    const day = (t: number) => Math.floor((t - this.origin) / MS_PER_DAY);
    const elapsed = (to - from) / 1000;
    return day(from) === day(to) ? elapsed : elapsed * this.p.h;
  }
  private activation(state: ActivationState, at: number): number {
    let sum = 0;
    state.reviews.forEach((t, i) => {
      // A trace made at this moment or later is not yet in memory.
      if (t < at) sum += this.seconds(t, at) ** -state.decays[i]!;
    });
    return Math.log(sum);
  }
  start(at: Date): MemoryState {
    return this.review({ reviews: [], decays: [] }, "good", at);
  }
  review(state: MemoryState, _grade: Grade, at: Date): MemoryState {
    const s = state as ActivationState;
    const m = this.activation(s, at.getTime());
    return {
      reviews: [...s.reviews, at.getTime()],
      decays: [...s.decays, this.p.c * Math.exp(m) + this.p.a],
    };
  }
  recall(state: MemoryState, at: Date): number {
    const m = this.activation(state as ActivationState, at.getTime());
    return 1 / (1 + Math.exp((this.p.threshold - m) / this.p.noise));
  }
}
type ActivationState = { reviews: number[]; decays: number[] };

/** The true learning and timing values of one student. */
export interface TrueParams {
  delta: number;
  lessonGain: number;
  wrongAnswerShare: number;
  assistance: { intercept: number; slope: number };
  questionGainMultiplier: Record<PracticeFormat, number>;
  lessonGainMultiplier: Record<LessonFormat, number>;
  focus: FocusSettings;
  /**
   * Evidence world: log-odds of a first-try correct answer right after a
   * text lesson. Undefined in run-001, which used lessonGain instead.
   */
  lessonTargetLogit?: number;
  /** True speed factor: 1 means the format baselines are right. */
  speed: number;
  /**
   * SD of log answer time (log minutes) for an answer on an item the student
   * has answered before. Guess in run 001, 1.45 in the evidence world.
   */
  timeNoise: number;
  /**
   * SD of log answer time for the first answer on an item. Left out, first
   * answers use `timeNoise`, as run 001 did.
   */
  firstTimeNoise?: number;
  /**
   * Divide the answer-time multiplier by its mean exp(σ²/2), so the mean
   * answer time is the format baseline whatever the spread. Off in run 001.
   */
  holdTimeMean: boolean;
  difficultySlope: number;
  minutesPerHop: number;
  /** Usual study minutes a day, before the pre-exam ramp. */
  minutesPerDay: number;
  /** Chance of skipping a day (guess). */
  skipChance: number;
}

/** One hidden student. */
export interface TrueStudent {
  model: StudentModel;
  params: TrueParams;
  memory: TrueMemory;
  /** The true prerequisite graph, which may differ from the extracted map. */
  items: Map<string, CourseItem>;
  theta: Map<string, number>;
  difficulty: Map<string, number>;
  memories: Map<string, MemoryState>;
  taught: Set<string>;
}

/**
 * Population settings for the sweeps in docs/research/73-simulated-students.md.
 * Each is a plain number with a unit, so a later fit to a student's own answer
 * log can fill them in (#520). Left out, the world's own values apply.
 */
export interface PopulationSweep {
  /** Logits added to every starting ability (0 keeps the world's mean). */
  studentLevelShift?: number;
  /**
   * Share of items, 0 to 1, that start learned with a memory from 30 days
   * ago: those with the highest starting ability. Left out, items with
   * ability above 1 logit (about 4%).
   */
  alreadyKnownShare?: number;
  /**
   * Mean study minutes per calendar day, before the pre-exam ramp, skipped
   * days included. Sets `minutesPerDay` from the skip chance and the day
   * spread, keeping the per-student spread.
   */
  minutesPerCalendarDay?: number;
}

/** Overrides for the guess sweeps: values the truth uses instead of the defaults. */
export type Sweep = Partial<Omit<TrueParams, "focus">> & {
  focus?: Partial<FocusSettings>;
} & PopulationSweep;

/** SD of the log multiplier on a day's minutes, one draw per day (guess). */
export const DAY_MINUTES_LOG_SD = 0.3;
/** SD of the log multiplier on a student's usual minutes (guess). */
export const STUDENT_MINUTES_LOG_SD = 0.3;
/** Usual study minutes on a study day before the multipliers (guess). */
export const BASE_MINUTES_PER_DAY = 45;

export interface MakeStudentArgs {
  model: StudentModel;
  /** The extracted map as the selector sees it (marks are not used here). */
  mapItems: readonly CourseItem[];
  links: readonly ParsedLink[];
  /** True difficulty per item. */
  difficulty: ReadonlyMap<string, number>;
  /** The selector's default settings, used as the matched truth. */
  defaults: SelectorSettings;
  focusDefaults: FocusSettings;
  /** Simulation start, for memory clocks. */
  start: Date;
  random: () => number;
  sweep?: Sweep;
  world?: World;
}

export function makeStudent(args: MakeStudentArgs): TrueStudent {
  const { model, defaults, focusDefaults, random } = args;
  const params: TrueParams = {
    delta: defaults.delta,
    lessonGain: defaults.lessonGain,
    wrongAnswerShare: defaults.wrongAnswerShare,
    assistance: { ...defaults.assistance },
    questionGainMultiplier: { ...defaults.questionGainMultiplier },
    lessonGainMultiplier: { ...defaults.lessonGainMultiplier },
    focus: { ...focusDefaults, effect: { ...focusDefaults.effect } },
    // Population spread, all guesses.
    speed: Math.exp(normal(random, 0, 0.25)),
    timeNoise: 0.3,
    holdTimeMean: false,
    difficultySlope: defaults.difficultySlope,
    minutesPerHop: defaults.minutesPerHop,
    minutesPerDay: BASE_MINUTES_PER_DAY * Math.exp(normal(random, 0, STUDENT_MINUTES_LOG_SD)),
    skipChance: 0.2,
  };

  if (model === "different-learner") {
    // Wide ranges around, not at, the selector's defaults (all guesses).
    params.delta = defaults.delta * Math.exp(normal(random, 0, 0.7));
    params.lessonGain = params.delta * uniform(random, 1, 5);
    params.wrongAnswerShare = random();
    params.assistance.slope = uniform(random, 0, 0.94);
    for (const k of Object.keys(params.questionGainMultiplier) as PracticeFormat[]) {
      params.questionGainMultiplier[k] = Math.exp(normal(random, 0, 0.3));
    }
    for (const k of Object.keys(params.lessonGainMultiplier) as LessonFormat[]) {
      params.lessonGainMultiplier[k] = Math.exp(normal(random, 0, 0.5));
    }
    params.focus.workTimeConstant = uniform(random, 40, 300);
    params.focus.restTimeConstant = uniform(random, 2, 15);
    params.speed *= Math.exp(normal(random, 0, 0.4));
  }

  if ((args.world ?? "evidence") === "evidence") {
    const [low, high] = EVIDENCE.deltaRange;
    params.delta = Math.exp(uniform(random, Math.log(low), Math.log(high)));
    params.wrongAnswerShare = EVIDENCE.wrongAnswerShare;
    params.lessonTargetLogit = normal(
      random,
      EVIDENCE.lessonTargetLogit.mean,
      EVIDENCE.lessonTargetLogit.studentSd,
    );
    params.timeNoise = EVIDENCE.timeNoise;
    params.firstTimeNoise = EVIDENCE.firstTimeNoise;
    params.holdTimeMean = EVIDENCE.holdTimeMean;
    if (!EVIDENCE.fatigue) params.focus.effect = { accuracy: 0, gain: 0 };
  }

  const sweep = args.sweep ?? {};
  const {
    focus: focusSweep,
    studentLevelShift = 0,
    alreadyKnownShare,
    minutesPerCalendarDay,
    ...rest
  } = sweep;
  Object.assign(params, rest);
  if (focusSweep) params.focus = { ...params.focus, ...focusSweep };
  if (minutesPerCalendarDay !== undefined) {
    // Undo the mean of the day spread and the skipped days; keep the student's own draw.
    const student = params.minutesPerDay / BASE_MINUTES_PER_DAY;
    params.minutesPerDay =
      (minutesPerCalendarDay * student) /
      ((1 - params.skipChance) *
        Math.exp(DAY_MINUTES_LOG_SD ** 2 / 2) *
        Math.exp(STUDENT_MINUTES_LOG_SD ** 2 / 2));
  }

  // Run 001 kept its guessed memories; the evidence world uses sourced ones (#176).
  const evidence = (args.world ?? "evidence") === "evidence";
  const rates = evidence ? EVIDENCE.forgetterRates : { fast: 2, slow: 0.5 };
  const memory: TrueMemory =
    model === "power-law-memory"
      ? evidence
        ? new ActivationMemory(EVIDENCE.activationMemory, args.start.getTime())
        : new PowerLawMemory()
      : new ScaledFsrsMemory(
          defaults.fsrs,
          model === "fast-forgetter" ? rates.fast : model === "slow-forgetter" ? rates.slow : 1,
          args.start.getTime(),
        );

  const items = trueGraph(args, model === "wrong-prerequisites");

  // Abilities: a student level, a topic effect and an item effect (guesses).
  // Most of a new course starts unknown.
  const studentLevel = normal(random, -1, 0.5) + studentLevelShift;
  const topicEffect = new Map<string, number>();
  const theta = new Map<string, number>();
  for (const item of items.values()) {
    const topic = item.id.split(".")[0]!;
    if (!topicEffect.has(topic)) topicEffect.set(topic, normal(random, 0, 0.5));
    let value = studentLevel + topicEffect.get(topic)! + normal(random, 0, 0.8);
    if (model === "wrong-prerequisites" && item.prerequisites.length === 0) value -= 1;
    theta.set(item.id, value);
  }

  // Items the student already knows well start with a memory from a month ago.
  const memories = new Map<string, MemoryState>();
  const taught = new Set<string>();
  const monthAgo = new Date(args.start.getTime() - 30 * MS_PER_DAY);
  const known =
    alreadyKnownShare === undefined
      ? [...theta].filter(([, value]) => value > 1).map(([id]) => id)
      : [...theta]
          .sort((a, b) => b[1] - a[1])
          .slice(0, Math.round(alreadyKnownShare * theta.size))
          .map(([id]) => id);
  for (const id of known) {
    memories.set(id, memory.start(monthAgo));
    taught.add(id);
  }

  return {
    model,
    params,
    memory,
    items,
    theta,
    difficulty: new Map(args.difficulty),
    memories,
    taught,
  };
}

/**
 * The true prerequisite graph. Normally the extracted map. For the
 * wrong-prerequisites student: weak links (confidence 0.65 or less) are not
 * real, about 10% of items have a hidden extra link from an earlier item in
 * the same topic, and 20% of items with several prerequisites need only one
 * of them (guesses).
 */
function trueGraph(args: MakeStudentArgs, scramble: boolean): Map<string, CourseItem> {
  const items = new Map<string, CourseItem>(
    args.mapItems.map((i) => [i.id, { ...i, prerequisites: [], dependents: [] }]),
  );
  const add = (from: string, to: string, anyOfGroup?: string) => {
    const a = items.get(from);
    const b = items.get(to);
    if (!a || !b || from === to) return;
    if (b.prerequisites.some((p) => p.itemId === from)) return;
    b.prerequisites.push({ itemId: from, ...(anyOfGroup ? { anyOfGroup } : {}) });
    a.dependents.push(to);
  };
  for (const link of args.links) {
    if (scramble && link.confidence <= 0.65) continue;
    add(link.from, link.to);
  }
  if (scramble) {
    const ids = [...items.keys()];
    for (const [index, id] of ids.entries()) {
      if (args.random() >= 0.1) continue;
      const topic = id.split(".")[0];
      const earlier = ids.slice(0, index).filter((e) => e.split(".")[0] === topic);
      if (earlier.length > 0) add(earlier[Math.floor(args.random() * earlier.length)]!, id);
    }
    for (const item of items.values()) {
      if (item.prerequisites.length >= 2 && args.random() < 0.2) {
        item.prerequisites = item.prerequisites.map((p) => ({
          itemId: p.itemId,
          anyOfGroup: "or",
        }));
      }
    }
  }
  return items;
}

/** The true own chance of a right answer at `at`: ability × recall, no prerequisites. */
export function trueOwnChance(
  student: TrueStudent,
  id: string,
  at: Date,
  discrimination: number,
  guessing = 0,
): number {
  const memory = student.memories.get(id);
  if (!memory) return 0;
  const ability = chanceCorrect(student.theta.get(id)!, {
    difficulty: student.difficulty.get(id)!,
    discrimination,
    guessing,
  });
  return ability * student.memory.recall(memory, at);
}

/** The true prerequisite factor at `at` (A8), from the true graph. */
export function truePrerequisiteFactor(
  student: TrueStudent,
  id: string,
  at: Date,
  discrimination: number,
): number {
  const item = student.items.get(id)!;
  let factor = 1;
  const groups = new Map<string, number>();
  for (const { itemId, anyOfGroup } of item.prerequisites) {
    const p = trueOwnChance(student, itemId, at, discrimination);
    if (anyOfGroup === undefined) factor *= p;
    else groups.set(anyOfGroup, (groups.get(anyOfGroup) ?? 1) * (1 - p));
  }
  for (const allFail of groups.values()) factor *= 1 - allFail;
  return factor;
}

/** Expected exam marks: sum of marks × own chance × prerequisite factor on `at`. */
export function trueExpectedMarks(
  student: TrueStudent,
  marks: ReadonlyMap<string, number>,
  at: Date,
  discrimination: number,
): number {
  let total = 0;
  for (const [id, w] of marks) {
    if (w === 0 || !student.items.has(id)) continue;
    total +=
      w *
      trueOwnChance(student, id, at, discrimination) *
      truePrerequisiteFactor(student, id, at, discrimination);
  }
  return total;
}

/**
 * Mean chance of a right free-response answer on the first try at `at`:
 * ability × recall × the true prerequisite factor, averaged over items. This
 * is the "accuracy before teaching" of docs/research/73-simulated-students.md
 * and the target of `shiftForStartingAccuracy`.
 */
export function meanStartingAccuracy(
  student: TrueStudent,
  at: Date,
  discrimination: number,
): number {
  let total = 0;
  for (const id of student.items.keys()) {
    const memory = student.memories.get(id);
    const ability = chanceCorrect(student.theta.get(id)!, {
      difficulty: student.difficulty.get(id)!,
      discrimination,
      guessing: 0,
    });
    const recall = memory ? student.memory.recall(memory, at) : 1;
    total += ability * recall * truePrerequisiteFactor(student, id, at, discrimination);
  }
  return student.items.size ? total / student.items.size : NaN;
}

/**
 * The `studentLevelShift` (logits) that brings the mean starting accuracy of
 * the students `build` makes to `target`, found by bisection. Accuracy rises
 * with the shift. `build` must draw the same students for every shift.
 * Throws if the target is outside what shifts of ±8 logits reach.
 */
export function shiftForStartingAccuracy(target: number, build: (shift: number) => number): number {
  let low = -8;
  let high = 8;
  if (!(build(low) <= target && target <= build(high))) {
    throw new Error(`Starting accuracy ${target} is not reachable by shifting ability`);
  }
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (build(mid) < target) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}
