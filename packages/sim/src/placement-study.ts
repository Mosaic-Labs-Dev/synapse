// Controlled one-session comparison for #307. Never used to select a real question.
import {
  chanceCorrect,
  expectedChanceCorrect,
  updateAbilityWith,
  type CourseItem,
  type ItemBelief,
  type QuestionParams,
  type SelectorSettings,
} from "@vanilla/core";
import { answerLoss } from "./placement.js";
import { mixSeed, seeded } from "./random.js";
import { trueExpectedMarks, type TrueStudent } from "./students.js";

type Estimate = ItemBelief["ability"];

export interface Trial {
  seed: number;
  width: number;
  slots: number;
  cap: number;
  connected: boolean;
  share: boolean;
  feedback: boolean;
  // Stop before the proposed next question if it buys no more than this.
  floor?: number;
}

/** Expected reduction in direct posterior variance, per minute. */
export function reductionRate(prior: Estimate, q: QuestionParams, minutes: number) {
  if (!(minutes > 0 && Number.isFinite(minutes))) throw new RangeError("Invalid minutes");
  const p = expectedChanceCorrect(prior, q);
  const variance = (score: number) => updateAbilityWith(prior, q, score).uncertainty ** 2;
  return (prior.uncertainty ** 2 - (p * variance(1) + (1 - p) * variance(0))) / minutes;
}

export function trial(
  { student, map }: { student: TrueStudent; map: readonly CourseItem[] },
  settings: SelectorSettings,
  config: Trial,
) {
  const { slots, cap, width, seed, connected, feedback, share, floor } = config;
  if (!Number.isInteger(slots) || !Number.isInteger(cap) || slots < cap || cap < 0 || !map.length)
    throw new RangeError("Invalid placement budget");
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    (floor !== undefined && !(floor >= 0 && Number.isFinite(floor)))
  )
    throw new RangeError("Invalid placement inputs");

  const minutes = settings.questionMinutes.worded;
  const theta = new Map(student.theta);
  const items = map.map(({ id, difficulty, prerequisites }, index) => ({
    id,
    index,
    prerequisites,
    attempts: 0,
    estimate: { mean: 0, uncertainty: width },
    q: { difficulty, discrimination: settings.discrimination, guessing: 0 },
  }));
  const byId = new Map(items.map((i) => [i.id, i]));
  type Item = (typeof items)[number];
  const path: string[] = [];
  const own = (item: Item) =>
    chanceCorrect(theta.get(item.id)!, { ...item.q, difficulty: student.difficulty.get(item.id)! });
  function ask(item: Item, teach: boolean) {
    // Align draws by learner, item and attempt, even if a policy changes order.
    const draw = seeded(mixSeed(seed, 0, item.index, item.attempts++))();
    const correct = draw < own(item);
    const before = item.estimate.mean;
    item.estimate = updateAbilityWith(item.estimate, item.q, Number(correct));
    if (share) {
      // Stress case only: pass the full direct change once, before teaching.
      for (const edge of item.prerequisites) {
        const parent = byId.get(edge.itemId)!;
        if (!parent.attempts) parent.estimate.mean += item.estimate.mean - before;
      }
    }
    if (teach) {
      theta.set(item.id, theta.get(item.id)! + student.params.delta);
      item.estimate.mean += settings.delta;
    }
    path.push(item.id);
  }

  // A strict comparison keeps the same shuffled order for ties in all arms.
  let crossed = false;
  let missedAlternative: boolean | null = null;
  while (path.length < cap) {
    const next = items.reduce((a, b) => {
      if (a.estimate.uncertainty !== b.estimate.uncertainty)
        return a.estimate.uncertainty > b.estimate.uncertainty ? a : b;
      return connected && b.prerequisites.length > a.prerequisites.length ? b : a;
    });
    if (floor !== undefined && reductionRate(next.estimate, next.q, minutes) <= floor) {
      crossed = true;
      // Audit the stopping decision without changing the chosen path.
      missedAlternative = items.some(
        (i) => !i.attempts && reductionRate(i.estimate, i.q, minutes) > floor,
      );
      break;
    }
    ask(next, feedback);
  }
  const length = path.length;

  // Within this controlled task the practice policy targets the largest predicted
  // direct increase in success probability. It cannot inspect the true graph.
  function gain(item: Item) {
    const { mean } = item.estimate;
    return chanceCorrect(mean + settings.delta, item.q) - chanceCorrect(mean, item.q);
  }
  while (path.length < slots) {
    const next = items.reduce((a, b) => (gain(b) > gain(a) ? b : a));
    ask(next, true);
  }

  // Held-out probes on every item after equal study time. Never update on a probe.
  let loss = 0,
    squaredError = 0;
  for (const item of items) {
    const forecast = expectedChanceCorrect(item.estimate, item.q);
    const truth = own(item);
    const correct = seeded(mixSeed(seed, 1, item.index))() < truth;
    loss += answerLoss(forecast, correct);
    squaredError += (forecast - truth) ** 2;
  }
  // Isolate A8 and learning, removing differential forgetting at the exam.
  const at = new Date(0);
  const memories = new Map(map.map(({ id }) => [id, student.memory.start(at)]));
  const marks = trueExpectedMarks(
    { ...student, theta, memories },
    new Map(map.map((i) => [i.id, i.marks])),
    at,
    settings.discrimination,
  );
  return {
    path,
    length,
    minutes: slots * minutes,
    missedAlternative,
    censored: floor === undefined ? null : !crossed,
    loss: loss / items.length,
    squaredError: squaredError / items.length,
    marks,
  };
}
