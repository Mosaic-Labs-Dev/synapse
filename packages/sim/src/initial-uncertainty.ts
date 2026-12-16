// A controlled response history for the B1 experiment in docs/research/286-initial-uncertainty.md.
// The selector is probed once. It cannot change which answers the forecasts face.
import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  expectedChanceCorrect,
  pickNext,
  STARTING_ABILITY_MEAN,
  updateAbilityWith,
  type CourseItem,
  type ItemBelief,
  type SelectorSettings,
} from "@synapse/core";
import { answerLoss, placementLength } from "./placement.js";
import { mixSeed, normal, seeded } from "./random.js";

interface World {
  mean: number;
  spread: number;
  noise: number;
}

/** The matched student, topic and item effects from students.ts, scaled together. */
export function history(
  seed: number,
  world: World,
  size: number,
  rounds: number,
  discrimination: number,
) {
  const random = seeded(seed);
  const student = normal(random, world.mean, world.spread * 0.5);
  const topics = Array.from({ length: 3 }, () => normal(random, 0, world.spread * 0.5));
  const items = Array.from({ length: size }, (_, i) => {
    const ability = student + topics[i % topics.length]! + normal(random, 0, world.spread * 0.8);
    const difficulty = normal(random);
    const estimate = difficulty + normal(random, 0, world.noise);
    const p = chanceCorrect(ability, { difficulty, discrimination, guessing: 0 });
    return { id: String(i), difficulty: estimate, p };
  });
  const answers = Array.from({ length: rounds }, () =>
    items.map(({ id, difficulty, p }) => ({ id, difficulty, correct: random() < p })),
  ).flat();
  const course = new Map<string, CourseItem>(
    items.map(({ id, difficulty }) => [
      id,
      { id, difficulty, marks: 1, prerequisites: [], dependents: [] },
    ]),
  );
  return { course, answers, drawSeed: mixSeed(seed, 1) };
}

export function replay(
  { course, answers, drawSeed }: ReturnType<typeof history>,
  settings: SelectorSettings,
  width: number,
  probeAfter: number,
  target: number,
) {
  const beliefs = new Map<string, ItemBelief>();
  for (const id of course.keys()) {
    beliefs.set(id, {
      ability: { mean: STARTING_ABILITY_MEAN, uncertainty: width },
      taught: false,
    });
  }
  const remaining: number[] = [];
  const losses: number[] = [];
  let thompson: string | undefined;
  let greedy: string | undefined;
  for (const { id, difficulty, correct } of answers) {
    const belief = beliefs.get(id)!;
    const q = { difficulty, discrimination: settings.discrimination, guessing: 0 };
    losses.push(answerLoss(expectedChanceCorrect(belief.ability, q), correct));
    belief.ability = updateAbilityWith(belief.ability, q, Number(correct));

    if (losses.length <= course.size) {
      const total = [...beliefs.values()].reduce((s, b) => s + b.ability.uncertainty ** 2, 0);
      remaining.push(total / (course.size * width ** 2));
    }
    if (losses.length === probeAfter) {
      // A diagnostic answer doesn't count as a lesson. All items remain untaught.
      const ctx = {
        items: course,
        beliefs,
        now: new Date("2027-05-12"),
        examDate: new Date("2027-05-15"),
        speedFactor: 1,
        focus: { gain: 1, accuracy: 1 },
        settings,
        random: seeded(drawSeed),
        options: DEFAULT_OPTIONS,
      };
      thompson = pickNext(ctx)?.itemId;
      greedy = pickNext({ ...ctx, options: { ...DEFAULT_OPTIONS, sampling: "mean" } })?.itemId;
    }
  }
  if (!thompson || !greedy) throw new Error("Missing selector probe");
  const untested = !answers.slice(0, probeAfter).some((a) => a.id === thompson);
  return { losses, length: placementLength(remaining, target), thompson, greedy, untested };
}

export const mean = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;

/** One grid fit using this student's prefix only. Keep early losses as originally incurred. */
export function refitLosses(start: number[], grid: number[][], after: number): number[] {
  if (!Number.isInteger(after) || after <= 0 || after >= start.length) {
    throw new RangeError("A refit needs both past and future answers");
  }
  if (!grid.length || grid.some((row) => row.length !== start.length)) {
    throw new RangeError("Expected candidates for the same response history");
  }
  const score = (row: number[]) => mean(row.slice(0, after));
  const winner = grid.reduce((best, row) => (score(row) < score(best) ? row : best));
  return [...start.slice(0, after), ...winner.slice(after)];
}
