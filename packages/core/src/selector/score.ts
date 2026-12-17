// Scoring candidates for the next question: expected exam-day marks gained
// per expected minute (ADR-0051), with prerequisites (ADR-0052), sampling
// from uncertainty (ADR-0053), expected time (ADR-0058), teaching and
// switching costs (ADR-0065) and gains per format (ADR-0066). With several
// exams, marks gained add up across them, weighted by importance (ADR-0056).
//
// This file is pure maths over plain inputs, so the app and the simulator
// (ADR-0055) run exactly the same code. `settingsFromTunables` reads every
// value from the tunables file.

import type { Ability, FsrsState } from "../learner/types.js";
import type { ItemId } from "../map/types.js";
import { Fsrs } from "../model/fsrs.js";
import { chanceCorrect, type QuestionParams } from "../model/irt.js";
import type { Tunables } from "../tunables/tunables.js";

export const PRACTICE_FORMATS = [
  "worded",
  "multiple-choice",
  "card",
  "open-ended",
  "drawing",
] as const;
export type PracticeFormat = (typeof PRACTICE_FORMATS)[number];

export const LESSON_FORMATS = [
  "text",
  "text-image",
  "video",
  "worked-example",
  "faded-worked-example",
] as const;
export type LessonFormat = (typeof LESSON_FORMATS)[number];

/**
 * The formats a front end can present. The selector scores only these
 * (item, format) pairs, so the pick is one the app can actually give and an
 * item's score is not raised by a format it cannot show (#171).
 */
export interface FormatChoice {
  questions: readonly PracticeFormat[];
  lessons: readonly LessonFormat[];
}

/** Every format of ADR-0066. The simulator and the default use these. */
export const ALL_FORMATS: FormatChoice = { questions: PRACTICE_FORMATS, lessons: LESSON_FORMATS };

/**
 * What marked practice presents today (ADR-0142): a short-answer question,
 * opened on an item's first turn by a text lesson from its passage.
 */
export const MARKED_PRACTICE_FORMATS: FormatChoice = { questions: ["worded"], lessons: ["text"] };

/** The question format asked right after a lesson (ADR-0065). */
const PRACTICE_AFTER_LESSON: PracticeFormat = "worded";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** One item of the course, as the selector sees it. */
export interface CourseItem {
  id: ItemId;
  /** Marks at stake on the exam (ADR-0030, ADR-0059). */
  marks: number;
  /** Difficulty of a typical exam question on this item, in logits. */
  difficulty: number;
  /** Direct prerequisites. Those sharing an `anyOfGroup` are alternatives (A8). */
  prerequisites: { itemId: ItemId; anyOfGroup?: string }[];
  /** Items that list this one as a direct prerequisite. */
  dependents: ItemId[];
}

/** What we believe about the student on one item. */
export interface ItemBelief {
  ability: Ability;
  /** FSRS memory; present once the item counts as learned (C43). */
  memory?: FsrsState;
  /** Whether the item has had a lesson (ADR-0065). */
  taught: boolean;
}

/** Switches the simulator uses to compare rules and ablations (ADR-0055). */
export interface SelectorOptions {
  /** Thompson sampling (ADR-0053), or point estimates for the greedy baseline. */
  sampling: "thompson" | "mean";
  /** Future reviews in the projection (C37): version 0 none, version 1 as planned. */
  projection: "v0" | "v1";
  /** Credit prerequisites for the marks they unlock (ADR-0052). */
  prerequisiteCredit: boolean;
  /** Count teaching, re-teach and switching time (ADR-0065). */
  teachingAndSwitchCosts: boolean;
  /** Use per-format gain multipliers (ADR-0066), or 1 for every format. */
  formatGains: boolean;
  /** Retention the calendar plans reviews at, for projection v1. */
  plannedRetention: number;
}

export const DEFAULT_OPTIONS: SelectorOptions = {
  sampling: "thompson",
  projection: "v1",
  prerequisiteCredit: true,
  teachingAndSwitchCosts: true,
  formatGains: true,
  plannedRetention: 0.9,
};

/** Every value the score uses, read once from the tunables. */
export interface SelectorSettings {
  fsrs: Fsrs;
  discrimination: number; // C13
  questionMinutes: Record<PracticeFormat, number>; // B3
  reteachMinutes: Record<PracticeFormat, number>; // B18
  lessonMinutes: Record<LessonFormat, number>; // B17
  questionGainMultiplier: Record<PracticeFormat, number>; // B22
  lessonGainMultiplier: Record<LessonFormat, number>; // B23
  delta: number; // B9
  lessonGain: number; // B20
  wrongAnswerShare: number; // C62
  assistance: { intercept: number; slope: number }; // C63
  difficultySlope: number; // C59
  minutesPerHop: number; // B19
  hopCap: number; // C58
  prerequisiteGuardrail: number; // C39
}

export function settingsFromTunables(tunables: Tunables): SelectorSettings {
  const [intercept, slope] = tunables.get<number[]>("C63");
  return {
    fsrs: Fsrs.fromTunables(tunables),
    discrimination: tunables.number("C13"),
    questionMinutes: tunables.get<Record<PracticeFormat, number>>("B3"),
    reteachMinutes: tunables.get<Record<PracticeFormat, number>>("B18"),
    lessonMinutes: tunables.get<Record<LessonFormat, number>>("B17"),
    questionGainMultiplier: tunables.get<Record<PracticeFormat, number>>("B22"),
    lessonGainMultiplier: tunables.get<Record<LessonFormat, number>>("B23"),
    delta: tunables.number("B9"),
    lessonGain: tunables.number("B20"),
    wrongAnswerShare: tunables.number("C62"),
    assistance: { intercept: intercept!, slope: slope! },
    difficultySlope: tunables.number("C59"),
    minutesPerHop: tunables.number("B19"),
    hopCap: tunables.number("C58"),
    prerequisiteGuardrail: tunables.number("C39"),
  };
}

/** One exam the student is preparing for (ADR-0056). */
export interface ExamTerm {
  date: Date;
  /** v_e: how much this exam counts to the student (C45). */
  importance: number;
  /**
   * w_i,e: marks at stake per item on this exam (ADR-0022, ADR-0059). An item
   * not listed is not tested on this exam. Leave out to use each item's `marks`.
   */
  marks?: ReadonlyMap<ItemId, number>;
}

/** Everything one pick needs. */
export interface PickContext {
  now: Date;
  /** The exam date when there is one exam. Ignored when `exams` is given. */
  examDate: Date;
  /**
   * Several exams (ADR-0056): an item's marks gained are the sum over exams
   * of importance x its marks on that exam x the change in its chance on that
   * exam's date. Exams whose date has passed drop out.
   */
  exams?: readonly ExamTerm[];
  items: ReadonlyMap<ItemId, CourseItem>;
  beliefs: ReadonlyMap<ItemId, ItemBelief>;
  /** Map hops from the previous item (C58), or undefined at the start of a session. */
  hopsFromPrevious?: ReadonlyMap<ItemId, number>;
  /** Personal speed factor (B10). */
  speedFactor: number;
  /** Focus effects (ADR-0060): multipliers on learning gain and on accuracy. 1 = fresh. */
  focus: { gain: number; accuracy: number };
  settings: SelectorSettings;
  options: SelectorOptions;
  /** Uniform random numbers in [0, 1), for sampling. Seeded in the simulator. */
  random: () => number;
  /** Formats the front end can present. Defaults to every format (ALL_FORMATS). */
  formats?: FormatChoice;
  /**
   * Debug record of each pick, for playtesting and bug reports (#174). Off
   * unless set. Write it to local storage or the console only (ADR-0068).
   */
  log?: (entry: SelectionLogEntry) => void;
}

/** Every scored candidate of one pick, best first, and the one picked. */
export interface SelectionLogEntry {
  /** ISO time of the pick, from the context's clock. */
  at: string;
  /** The candidate returned by `pickNext`, or undefined if nothing could be asked. */
  picked: Candidate | undefined;
  /** All candidates with their score parts, ordered by score. No cut-off. */
  candidates: Candidate[];
}

/** Write one JSON line per pick to stderr. The MCP stdio transport owns stdout. */
export function consoleSelectionLog(entry: SelectionLogEntry): void {
  console.error(JSON.stringify({ selection: entry }));
}

/** One scored candidate. */
export interface Candidate {
  itemId: ItemId;
  questionFormat: PracticeFormat;
  /** Set when the item is untaught: a lesson comes first. */
  lessonFormat?: LessonFormat;
  /** Expected exam marks gained. */
  marksGained: number;
  minutes: number;
  /** marksGained / minutes. */
  score: number;
  /** Chance of a correct answer now, used for P(wrong) and the stop rule. */
  chanceRightNow: number;
}

/**
 * Scores every allowed (item, format) pair and returns them best first, so the
 * item and its format are chosen together (ADR-0058, ADR-0065, ADR-0066). An
 * untaught item pairs with each lesson format in `ctx.formats`, followed by a
 * worded question; a taught item pairs with each question format. Items whose
 * prerequisites are very unlikely to be known are skipped (C39).
 */
export function scoreCandidates(ctx: PickContext): Candidate[] {
  const view = new PickView(ctx);
  const candidates: Candidate[] = [];
  for (const item of ctx.items.values()) {
    if (view.prerequisiteChanceNow(item) < ctx.settings.prerequisiteGuardrail) continue;
    candidates.push(...view.candidatesFor(item));
  }
  return candidates.sort((a, b) => b.score - a.score);
}

/** The best candidate, or undefined if nothing can be asked. */
export function pickNext(ctx: PickContext): Candidate | undefined {
  const candidates = scoreCandidates(ctx);
  const picked = candidates[0];
  ctx.log?.({ at: ctx.now.toISOString(), picked, candidates });
  return picked;
}

/**
 * The exams a pick counts (ADR-0056). One exam on `examDate` with each item's
 * `marks` and importance 1 when `exams` is not given; otherwise the exams
 * whose date has not passed.
 */
export function activeExams(ctx: Pick<PickContext, "now" | "examDate" | "exams">): ExamTerm[] {
  if (!ctx.exams) return [{ date: ctx.examDate, importance: 1 }];
  return ctx.exams.filter((exam) => exam.date.getTime() > ctx.now.getTime());
}

/**
 * Per-pick working state: the ability drawn for each item, shared by every
 * exam, so prerequisites, dependents and exams all use the same draw.
 */
class PickView {
  private readonly theta = new Map<ItemId, number>();
  private readonly exams: { importance: number; view: ExamView }[];

  constructor(private readonly ctx: PickContext) {
    this.exams = activeExams(ctx).map((exam) => ({
      importance: exam.importance,
      view: new ExamView(
        ctx,
        exam,
        (id) => this.thetaOf(id),
        (id) => this.belief(id),
      ),
    }));
  }

  candidatesFor(item: CourseItem): Candidate[] {
    const { ctx } = this;
    const s = ctx.settings;
    const belief = this.belief(item.id);
    const theta = this.thetaOf(item.id);
    const examQuestion = this.questionParams(item, 0);
    const abilityChance = chanceCorrect(theta, examQuestion);
    const recallNow = belief.memory ? s.fsrs.recallAt(belief.memory, ctx.now) : 1;
    const chanceRight = abilityChance * recallNow * ctx.focus.accuracy;

    const formats = ctx.formats ?? ALL_FORMATS;
    const out: Candidate[] = [];
    // Untaught items are always taught first; the ADR-0065 ablation only
    // removes the costs, not the lesson.
    if (!belief.taught) {
      for (const lesson of formats.lessons) {
        const gain = this.lessonGain(lesson, abilityChance);
        // The question is asked after the lesson, so its chance uses the taught ability (#228).
        const rightAfterLesson =
          chanceCorrect(theta + gain, examQuestion) * recallNow * ctx.focus.accuracy;
        out.push(this.candidate(item, PRACTICE_AFTER_LESSON, lesson, gain, rightAfterLesson));
      }
    } else {
      for (const format of formats.questions) {
        const gain = belief.memory ? 0 : this.questionGain(format, abilityChance);
        const right = belief.memory
          ? chanceRight
          : chanceCorrect(theta, this.questionParams(item, guessingFor(format))) *
            ctx.focus.accuracy;
        out.push(this.candidate(item, format, undefined, gain, right));
      }
    }
    return out;
  }

  /** Builds one candidate given the ability gain it brings (0 for reviews). */
  private candidate(
    item: CourseItem,
    questionFormat: PracticeFormat,
    lessonFormat: LessonFormat | undefined,
    abilityGain: number,
    chanceRightNow: number,
  ): Candidate {
    let marksGained = 0;
    for (const { importance, view } of this.exams) {
      marksGained += importance * view.marksGained(item, abilityGain);
    }
    const minutes = this.expectedMinutes(item, questionFormat, lessonFormat, chanceRightNow);
    return {
      itemId: item.id,
      questionFormat,
      ...(lessonFormat ? { lessonFormat } : {}),
      marksGained,
      minutes,
      score: marksGained / minutes,
      chanceRightNow,
    };
  }

  /** ADR-0058 plus ADR-0065. */
  private expectedMinutes(
    item: CourseItem,
    format: PracticeFormat,
    lesson: LessonFormat | undefined,
    chanceRightNow: number,
  ): number {
    const { ctx } = this;
    const s = ctx.settings;
    let minutes =
      s.questionMinutes[format] * Math.exp(s.difficultySlope * item.difficulty) * ctx.speedFactor;
    if (ctx.options.teachingAndSwitchCosts) {
      if (lesson) minutes += s.lessonMinutes[lesson];
      minutes += (1 - chanceRightNow) * s.reteachMinutes[format];
      if (ctx.hopsFromPrevious) {
        const hops = Math.min(ctx.hopsFromPrevious.get(item.id) ?? s.hopCap, s.hopCap);
        minutes += hops * s.minutesPerHop;
      }
    }
    return minutes;
  }

  /** ADR-0066: question gain = delta x m_f x (P + (1 - P) c). */
  private questionGain(format: PracticeFormat, chance: number): number {
    const s = this.ctx.settings;
    const m = this.ctx.options.formatGains ? s.questionGainMultiplier[format] : 1;
    return s.delta * m * (chance + (1 - chance) * s.wrongAnswerShare) * this.ctx.focus.gain;
  }

  /** ADR-0066: lesson gain = B20 x m_f x a(P). */
  private lessonGain(format: LessonFormat, chance: number): number {
    const s = this.ctx.settings;
    const m = this.ctx.options.formatGains ? s.lessonGainMultiplier[format] : 1;
    const assistance = Math.exp(s.assistance.intercept - s.assistance.slope * chance);
    return s.lessonGain * m * assistance * this.ctx.focus.gain;
  }

  /** The same factor with chances right now, for the guardrail (C39). */
  prerequisiteChanceNow(item: CourseItem): number {
    const { ctx } = this;
    return combinePrerequisites(item, (id) => {
      const prereq = ctx.items.get(id);
      if (!prereq) return 1;
      const belief = this.belief(id);
      const recall = belief.memory ? ctx.settings.fsrs.recallAt(belief.memory, ctx.now) : 1;
      return chanceCorrect(this.thetaOf(id), this.questionParams(prereq, 0)) * recall;
    });
  }

  private thetaOf(id: ItemId): number {
    const cached = this.theta.get(id);
    if (cached !== undefined) return cached;
    const { mean, uncertainty } = this.belief(id).ability;
    const value =
      this.ctx.options.sampling === "thompson"
        ? mean + uncertainty * standardNormal(this.ctx.random)
        : mean;
    this.theta.set(id, value);
    return value;
  }

  private belief(id: ItemId): ItemBelief {
    const belief = this.ctx.beliefs.get(id);
    if (!belief) throw new Error(`No belief for item ${id}`);
    return belief;
  }

  private questionParams(item: CourseItem, guessing: number): QuestionParams {
    return {
      difficulty: item.difficulty,
      discrimination: this.ctx.settings.discrimination,
      guessing,
    };
  }
}

/**
 * One exam's part of a pick: the item's chance on that exam's date, cached per
 * item, and the marks a question now gains on that exam (ADR-0051, ADR-0052).
 */
class ExamView {
  private readonly ownExam = new Map<ItemId, number>();
  /** Exam-day recall after a review now, per learned item (format doesn't change it). */
  private readonly reviewedRecall = new Map<ItemId, number>();
  /** Exam-day recall of a memory that starts now: the same for every unlearned item. */
  private freshRecall: number | undefined;
  private readonly daysToExam: number;
  private readonly examDate: Date;

  constructor(
    private readonly ctx: PickContext,
    private readonly exam: ExamTerm,
    private readonly thetaOf: (id: ItemId) => number,
    private readonly belief: (id: ItemId) => ItemBelief,
  ) {
    this.examDate = exam.date;
    this.daysToExam = (exam.date.getTime() - ctx.now.getTime()) / MS_PER_DAY;
  }

  /** w_i,e: the item's marks on this exam. */
  private marksOf(item: CourseItem): number {
    const { marks } = this.exam;
    return marks ? (marks.get(item.id) ?? 0) : item.marks;
  }

  /** Marks gained on this exam if the item is asked now, with the prerequisite credit. */
  marksGained(item: CourseItem, abilityGain: number): number {
    const before = this.ownExamChance(item.id);
    const after = this.ownExamChanceIfAsked(item.id, abilityGain);
    let gained = this.marksOf(item) * (after - before) * this.prerequisiteFactor(item);
    if (this.ctx.options.prerequisiteCredit) {
      for (const dependentId of item.dependents) {
        const dependent = this.ctx.items.get(dependentId);
        if (!dependent) continue;
        const own = this.ownExamChance(dependentId);
        const change =
          this.prerequisiteFactor(dependent, item.id, after) - this.prerequisiteFactor(dependent);
        gained += this.marksOf(dependent) * own * change;
      }
    }
    return gained;
  }

  private questionParams(item: CourseItem, guessing: number): QuestionParams {
    return {
      difficulty: item.difficulty,
      discrimination: this.ctx.settings.discrimination,
      guessing,
    };
  }

  /** The item's own exam-day chance, A x R(exam), without prerequisites. */
  private ownExamChance(id: ItemId): number {
    const cached = this.ownExam.get(id);
    if (cached !== undefined) return cached;
    const item = this.ctx.items.get(id);
    const belief = this.belief(id);
    if (!item) return 0;
    const ability = chanceCorrect(this.thetaOf(id), this.questionParams(item, 0));
    const value = ability * this.examRecall(belief.memory);
    this.ownExam.set(id, value);
    return value;
  }

  /**
   * The own exam-day chance if asked now (ADR-0051). A learned item gets a
   * review: recalled with chance R(now), else forgotten. An unlearned item
   * gains ability; its memory starts now.
   */
  private ownExamChanceIfAsked(id: ItemId, abilityGain: number): number {
    const { ctx } = this;
    const item = ctx.items.get(id)!;
    const belief = this.belief(id);
    const theta = this.thetaOf(id);
    if (belief.memory) {
      let recall = this.reviewedRecall.get(id);
      if (recall === undefined) {
        const fsrs = ctx.settings.fsrs;
        const recallNow = fsrs.recallAt(belief.memory, ctx.now);
        const retention = ctx.options.plannedRetention;
        const ifRecalled = fsrs.review(belief.memory, "good", ctx.now, retention);
        const ifForgotten = fsrs.review(belief.memory, "again", ctx.now, retention);
        recall =
          recallNow * this.examRecall(ifRecalled) + (1 - recallNow) * this.examRecall(ifForgotten);
        this.reviewedRecall.set(id, recall);
      }
      return chanceCorrect(theta, this.questionParams(item, 0)) * recall;
    }
    const ability = chanceCorrect(theta + abilityGain, this.questionParams(item, 0));
    return ability * this.examRecall(undefined);
  }

  /**
   * Recall on exam day (C37). With no memory yet, a memory that starts now
   * with a "good" answer, so learning now and learning later are compared on
   * the same footing.
   */
  private examRecall(memory: FsrsState | undefined): number {
    if (!memory) return (this.freshRecall ??= this.projectRecall(undefined));
    return this.projectRecall(memory);
  }

  private projectRecall(memory: FsrsState | undefined): number {
    const { ctx } = this;
    const fsrs = ctx.settings.fsrs;
    const state = memory ?? fsrs.review(undefined, "good", ctx.now, ctx.options.plannedRetention);
    if (ctx.options.projection === "v0" || this.daysToExam <= 0) {
      return fsrs.recallAt(state, this.examDate);
    }
    return recallWithPlannedReviews(
      fsrs,
      state,
      this.examDate,
      ctx.options.plannedRetention,
      ctx.now,
    );
  }

  /**
   * The prerequisite factor of A8 for an item: AND prerequisites multiply,
   * each OR group counts as 1 - product of (1 - chance). Optionally with one
   * prerequisite's chance replaced, to price what changing it unlocks.
   */
  private prerequisiteFactor(item: CourseItem, replaceId?: ItemId, replaceWith?: number): number {
    const chance = (id: ItemId) =>
      id === replaceId && replaceWith !== undefined ? replaceWith : this.ownExamChance(id);
    return combinePrerequisites(item, chance);
  }
}

function combinePrerequisites(item: CourseItem, chance: (id: ItemId) => number): number {
  let factor = 1;
  const groups = new Map<string, number>();
  for (const { itemId, anyOfGroup } of item.prerequisites) {
    const p = chance(itemId);
    if (anyOfGroup === undefined) {
      factor *= p;
    } else {
      // Track the chance that every alternative in the group fails.
      groups.set(anyOfGroup, (groups.get(anyOfGroup) ?? 1) * (1 - p));
    }
  }
  for (const allFail of groups.values()) factor *= 1 - allFail;
  return factor;
}

/** Guessing floor per format (A1). Multiple choice assumes four options. */
function guessingFor(format: PracticeFormat): number {
  return format === "multiple-choice" ? 0.25 : 0;
}

/**
 * Projection version 1 (C37): reviews happen whenever the calendar plans
 * them, at the planned retention, until the exam. Each planned review is
 * assumed to succeed, a simplification the simulator tests. The memory
 * after a review now has its next review planned from now, so it is never
 * moved to tomorrow.
 */
export function recallWithPlannedReviews(
  fsrs: Fsrs,
  memory: FsrsState,
  examDate: Date,
  plannedRetention: number,
  now: Date,
): number {
  // An overdue item is planned for tomorrow at the earliest: asking it now
  // is then compared with asking it a day later.
  const earliest = now.getTime() + MS_PER_DAY;
  let state = memory;
  for (let i = 0; i < 100; i++) {
    const due = Math.max(new Date(state.due).getTime(), earliest);
    if (due >= examDate.getTime()) break;
    state = fsrs.review(state, "good", new Date(due), plannedRetention);
  }
  return fsrs.recallAt(state, examDate);
}

/** A standard normal draw (Box-Muller). */
export function standardNormal(random: () => number): number {
  const u = 1 - random();
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Map hops from one item to every item within `cap`, through prerequisite
 * links in either direction (C58). Items not reached count as the cap.
 */
export function hopsFrom(
  start: ItemId,
  items: ReadonlyMap<ItemId, CourseItem>,
  cap: number,
): Map<ItemId, number> {
  const hops = new Map<ItemId, number>([[start, 0]]);
  let frontier = [start];
  for (let distance = 1; distance <= cap && frontier.length > 0; distance++) {
    const next: ItemId[] = [];
    for (const id of frontier) {
      const item = items.get(id);
      if (!item) continue;
      const neighbours = [...item.prerequisites.map((p) => p.itemId), ...item.dependents];
      for (const n of neighbours) {
        if (hops.has(n)) continue;
        hops.set(n, distance);
        next.push(n);
      }
    }
    frontier = next;
  }
  return hops;
}
