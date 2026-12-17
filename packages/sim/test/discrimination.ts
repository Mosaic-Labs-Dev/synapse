// Standalone research check for #287, outside the simulator CLI and package build.
// Design, sources and limits in docs/research/287-discrimination.md.
import assert from "node:assert/strict";
import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  expectedChanceCorrect,
  guessingFloor,
  loadTunables,
  pickNext,
  questionParams,
  settingsFromTunables,
  startingAbility,
  updateAbility,
  type CourseItem,
  type ItemBelief,
  type Question,
  type QuestionFormat,
  type SelectorOptions,
} from "@vanilla/core";
import { mixSeed, normal, seeded } from "../src/random.js";
import { EVIDENCE } from "../src/students.js";

const count = Number(process.argv[2]);
const sampling = process.argv[3] ?? DEFAULT_OPTIONS.sampling;
assert(sampling === "thompson" || sampling === "mean", "Use thompson or mean");
assert(Number.isSafeInteger(count) && count > 1, "Pass a replicate count greater than one");
const base = await loadTunables();
const prior = startingAbility(base);
const common = base.number("C13");
// Reciprocal stress around C13. These are illustrative extremes only.
const low = common / 2;
const high = common * 2;
const arms = [common, low, high].map((slope) => {
  const tutor = base.forStudent(base.withOverride({}, "C13", "manual", slope));
  const settings = settingsFromTunables(tutor);
  assert.equal(settings.discrimination, slope);
  return { tutor, settings, slope };
});

// One card now, no later reviews (ADR-0051 v0). Start each item with the
// same independently supplied Good memory. Three-day intervals (ADR-0055).
const day = 24 * 60 * 60 * 1000;
const start = new Date(0);
const now = new Date(3 * day);
const examDate = new Date(now.getTime() + 3 * day);
const options: SelectorOptions = { ...DEFAULT_OPTIONS, sampling, projection: "v0" };
const fsrs = settingsFromTunables(base).fsrs;
const retention = base.number("B7");
const memory = fsrs.review(undefined, "good", start, retention);
const recall = fsrs.recallAt(memory, now);
const unchanged = fsrs.recallAt(memory, examDate);
const good = fsrs.recallAt(fsrs.review(memory, "good", now, retention), examDate);
const again = fsrs.recallAt(fsrs.review(memory, "again", now, retention), examDate);

// Build the observation and both potential exam outcomes before comparing arms.
// Like simulate.ts the card succeeds with probability ability × recall.
function item(
  id: string,
  discrimination: number,
  format: QuestionFormat,
  noise: number,
  random: () => number,
) {
  const theta = normal(random, prior.mean, prior.uncertainty);
  const difficulty = normal(random);
  const question: Question = {
    id,
    format,
    difficulty: difficulty + noise * normal(random),
    ...(format === "multiple-choice" ? { options: ["A", "B", "C", "D"], correctOption: 0 } : {}),
    createdAt: start.toISOString(),
    itemIds: [id],
    prompt: "Diagnostic",
    rubric: [{ itemId: id, marks: 1, criteria: "Correct" }],
  };
  const truth = { difficulty, discrimination, guessing: guessingFloor(question) };
  const score = Number(random() < chanceCorrect(theta, truth));
  const p = chanceCorrect(theta, { ...truth, guessing: 0 });
  const win = p * recall;
  return {
    id,
    theta,
    question,
    score,
    p,
    before: p * unchanged,
    after: p * (win * good + (1 - win) * again),
  };
}

function trial(slopes: number[], format: QuestionFormat, noise: number, seed: number) {
  const random = seeded(seed);
  const bank = slopes.map((slope, i) => item(String(i), slope, format, noise, random));
  const items = new Map<string, CourseItem>();
  for (const { id, question } of bank) {
    items.set(id, {
      id,
      difficulty: question.difficulty!,
      marks: 1,
      prerequisites: [],
      dependents: [],
    });
  }
  return arms.map(({ tutor, settings, slope }) => {
    const beliefs = new Map<string, ItemBelief>();
    let squaredError = 0;
    let brier = 0;
    for (const { id, question, theta, p, score } of bank) {
      const params = questionParams(question, tutor);
      assert.equal(params.discrimination, slope);
      const ability = updateAbility(prior, question, score, tutor);
      beliefs.set(id, { ability, taught: true, memory });
      squaredError += (theta - ability.mean) ** 2;
      // Independent unaided binary probe before forgetting. Integrate over
      // both possible results rather than sampling a second correct/incorrect.
      const estimate = expectedChanceCorrect(ability, { ...params, guessing: 0 });
      brier += p * (1 - estimate) ** 2 + (1 - p) * estimate ** 2;
    }
    const pick = pickNext({
      now,
      examDate,
      items,
      beliefs,
      options,
      settings,
      speedFactor: 1,
      focus: { gain: 1, accuracy: 1 },
      random: seeded(mixSeed(seed, 1)),
    });
    assert(pick && items.has(pick.itemId) && pick.questionFormat === "card");
    const marks = bank.reduce((sum, q) => sum + (q.id === pick.itemId ? q.after : q.before), 0);
    assert(Number.isFinite(squaredError + brier + marks));
    return {
      pick: pick.itemId,
      marks,
      mse: squaredError / bank.length,
      brier: brier / bank.length,
    };
  });
}

for (const truth of [
  [common, common],
  [low, common],
  [low, high],
  [common, high],
]) {
  for (const noise of [0, EVIDENCE.difficultyNoise]) {
    for (const format of ["free-text", "multiple-choice"] as const) {
      const totals = arms.map(() => ({
        mse: 0,
        brier: 0,
        changed: 0,
        marks: 0,
        sum: 0,
        squares: 0,
      }));
      for (let seed = 0; seed < count; seed++) {
        const results = trial(truth, format, noise, seed);
        const baseline = results[0]!;
        results.forEach((r, i) => {
          const t = totals[i]!;
          const diff = r.marks - baseline.marks;
          if (r.pick === baseline.pick) assert.equal(diff, 0);
          else t.changed++;
          t.mse += r.mse;
          t.brier += r.brier;
          t.marks += r.marks;
          t.sum += diff;
          t.squares += diff * diff;
        });
      }
      const summary = totals.map((t, i) => ({
        slope: arms[i]!.slope,
        rmse: Math.sqrt(t.mse / count),
        brier: t.brier / count,
        changed: t.changed / count,
        marks: t.marks / count,
        delta: t.sum / count,
        se: Math.sqrt((t.squares - t.sum ** 2 / count) / (count - 1) / count),
      }));
      console.log(JSON.stringify({ sampling, truth, format, noise, count, summary }));
    }
  }
}
