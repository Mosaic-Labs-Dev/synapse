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
} from "@synapse/core";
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
   * (Koedinger et al. 2023) up to 0.48, the highest of six MATHia workspace
   * slopes (0.16 to 0.48; ERIC ED675636, Table 4). Where this course sits is
   * unknown, so each student draws log-uniformly across the range. The range
   * mixes content and student differences: a scenario assumption, unverified
   * (docs/research/69-learning-step.md).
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
   * No published per-minute fatigue values (#72); microbreaks show no
   * significant performance gain (Albulescu et al. 2022). The truth has no
   * fatigue; fatigue is a sweep.
   */
  fatigue: false,
};

/** How a true memory works. */
export interface TrueMemory {
  start(at: Date): MemoryState;
  review(state: MemoryState, grade: Grade, at: Date): MemoryState;
  recall(state: MemoryState, at: Date): number;
}
export type MemoryState = FsrsState | { reviews: number[] };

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
 * guesses chosen so one review gives about 0.9 recall a day later.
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
  /** Spread of log answer times around the true mean (guess). */
  timeNoise: number;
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

/** Overrides for the guess sweeps: values the truth uses instead of the defaults. */
export type Sweep = Partial<Omit<TrueParams, "focus">> & { focus?: Partial<FocusSettings> };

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
    difficultySlope: defaults.difficultySlope,
    minutesPerHop: defaults.minutesPerHop,
    minutesPerDay: 45 * Math.exp(normal(random, 0, 0.3)),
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
    if (!EVIDENCE.fatigue) params.focus.effect = { accuracy: 0, gain: 0 };
  }

  const sweep = args.sweep ?? {};
  const { focus: focusSweep, ...rest } = sweep;
  Object.assign(params, rest);
  if (focusSweep) params.focus = { ...params.focus, ...focusSweep };

  const memory: TrueMemory =
    model === "power-law-memory"
      ? new PowerLawMemory()
      : new ScaledFsrsMemory(
          defaults.fsrs,
          model === "fast-forgetter" ? 2 : model === "slow-forgetter" ? 0.5 : 1,
          args.start.getTime(),
        );

  const items = trueGraph(args, model === "wrong-prerequisites");

  // Abilities: a student level, a topic effect and an item effect (guesses).
  // Most of a new course starts unknown.
  const studentLevel = normal(random, -1, 0.5);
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
  for (const [id, value] of theta) {
    if (value > 1) {
      memories.set(id, memory.start(monthAgo));
      taught.add(id);
    }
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
