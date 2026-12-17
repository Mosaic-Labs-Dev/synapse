// #314. A review-only control on the #306 fixture. No live scoring switch.
import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  scoreCandidates,
  standardNormal,
  updateAbilityWith,
  type Ability,
  type CourseItem,
  type PickContext,
  type SelectorSettings,
} from "@vanilla/core";
import { choose } from "./policies.js";
import { mixSeed, seeded } from "./random.js";
import { draw, guess, layout, pairedRates, rotations, routes } from "./sharing.js";

type Truth = "product" | "ability" | "shared";
type Cell = { truth: Truth; wrongLinks: boolean; days: 3 | 21 | 90 };
type Policy = { c1: 0 | 0.5 | 1; a8: boolean; guard: boolean };
const incumbent: Policy = { c1: 0, a8: true, guard: true };

// The 'both' stress case from sharing-report.ts, not a fit to learners.
const world = { mean: -1, student: 0.5, topic: 0.5, item: 0.8, rho: 0.5 };
const at = (day: number) => new Date(Date.UTC(2027, 4, 12 + day)); // #306 day zero

export function prerequisiteGraph(wrongLinks: boolean) {
  const graph = layout("first", wrongLinks ? "first" : "none");
  // Make the two middle items of each pair jointly necessary at the tips.
  // Only root-to-middle links can be wrong. Keep the true graph fixed.
  for (const links of [graph.parents, graph.tutor]) {
    for (const parents of links) {
      const parent = parents[0];
      if (parent !== undefined && links[parent]!.length) parents.push(parent ^ 1);
    }
  }
  return graph;
}

// Both practice and the exam use this law. Given the hidden abilities,
// independent retrieval multiplies marginal recalls. One common uniform
// threshold instead gives joint recall min(R) for all required items.
// The ability-only world already correlates theta along the true edges.
export function trueAnswer(
  truth: Truth,
  item: number,
  parents: number[],
  ability: number[],
  recall: number[],
) {
  let skill = ability[item]!;
  let memory = recall[item]!;
  if (truth !== "ability") {
    for (const p of parents) {
      skill *= ability[p]!;
      memory = truth === "shared" ? Math.min(memory, recall[p]!) : memory * recall[p]!;
    }
  }
  return skill * memory;
}

function course(tutor: number[][]) {
  const items = new Map<string, CourseItem>();
  tutor.forEach((parents, i) => {
    items.set(String(i), {
      id: String(i),
      marks: 1,
      difficulty: 0,
      prerequisites: parents.map((p) => ({ itemId: String(p) })),
      dependents: tutor.flatMap((ps, j) => (ps.includes(i) ? [String(j)] : [])),
    });
  });
  return items;
}

// All three calls see identical pre-sampled abilities and times. Keep
// eligibility from the linked graph even when removing A8 from own marks.
export function wordedReviews(ctx: PickContext, a8: boolean) {
  if (ctx.options.sampling !== "mean" || !ctx.options.prerequisiteCredit)
    throw new Error("Expected frozen draws with direct credit enabled");
  const worded = (c: PickContext) =>
    scoreCandidates(c).filter((candidate) => candidate.questionFormat === "worded");
  const full = worded(ctx);
  if (a8) return full;
  const options = { ...ctx.options, prerequisiteCredit: false };
  const linked = worded({ ...ctx, options });
  const items = new Map<string, CourseItem>();
  for (const [id, item] of ctx.items) items.set(id, { ...item, prerequisites: [] });
  const plain = worded({ ...ctx, options, items });
  const own = new Map(linked.map((c) => [c.itemId, c.marksGained]));
  const bare = new Map(plain.map((c) => [c.itemId, c.marksGained]));
  return (
    full
      .map((c) => {
        const directCredit = c.marksGained - own.get(c.itemId)!;
        const marksGained = bare.get(c.itemId)! + directCredit;
        return { ...c, marksGained, score: marksGained / c.minutes };
      })
      // Restore course order on ties, so the linked score cannot break them.
      .sort((a, b) => b.score - a.score || Number(a.itemId) - Number(b.itemId))
  );
}

export function reviewCourse(
  settings: SelectorSettings,
  prior: Ability,
  cell: Cell,
  learner: number,
  policy: Policy | "random",
) {
  // Random has its own fixed policy, including the unmodified C39.
  const arm = policy === "random" ? incumbent : policy;
  const graph = prerequisiteGraph(cell.wrongLinks);
  const { theta, q } = draw(graph, world, learner, settings.discrimination);
  const ability = theta.map((value) => chanceCorrect(value, q));
  const items = course(graph.tutor);
  const direct = routes(graph, "D");
  const shifts = new Map<number, number>();
  const tested = new Map<number, Ability>();
  const sample = seeded(mixSeed(314, learner, 0));
  const random = seeded(mixSeed(314, learner, 1));
  const answers = seeded(mixSeed(314, learner, 2));
  const options = {
    ...DEFAULT_OPTIONS,
    sampling: "mean" as const,
    projection: "v0" as const,
    prerequisiteCredit: true,
    teachingAndSwitchCosts: false,
  };
  // The tutor knows the initial exposure, FSRS clock and observed grades.
  // Only the student's true ability and joint success law remain hidden.
  const { fsrs } = settings;
  const memory = theta.map(() => fsrs.review(undefined, "good", at(-1), options.plannedRetention));
  const recallAt = (date: Date) => memory.map((state) => fsrs.recallAt(state, date));
  const chance = (i: number, recall: number[]) =>
    trueAnswer(cell.truth, i, graph.parents[i]!, ability, recall);
  const examDate = at(cell.days);
  const picks: number[] = [];
  const probabilities: number[] = [];
  let excluded = 0;
  // #306 allocates one worded opportunity per two items. Spread the
  // six slots evenly across the shortest ADR-0055 horizon in every cell.
  const slots = items.size / 2;
  for (let slot = 0; slot < slots; slot++) {
    const now = at(Math.floor((slot * 3) / slots));
    const estimates = direct.map(
      (weights, i) => tested.get(i) ?? guess(prior, shifts, weights, arm.c1),
    );
    // Thompson draws by item, independent of which candidates C39 hides.
    const beliefs = new Map(
      estimates.map(({ mean, uncertainty }, i) => [
        String(i),
        {
          taught: true,
          memory: memory[i]!,
          ability: { mean: mean + uncertainty * standardNormal(sample), uncertainty },
        },
      ]),
    );
    const ctx: PickContext = {
      now,
      examDate,
      items,
      beliefs,
      options,
      random,
      settings: arm.guard ? settings : { ...settings, prerequisiteGuardrail: 0 },
      focus: { gain: 1, accuracy: 1 },
      speedFactor: 1,
    };
    const choices = wordedReviews(ctx, arm.a8);
    excluded += items.size - new Set(choices.map((c) => c.itemId)).size;
    const pick = policy === "random" ? choose("random", ctx) : choices[0];
    if (!pick) throw new Error("Expected an eligible root");
    const i = Number(pick.itemId);
    const p = chance(i, recallAt(now));
    picks.push(i);
    probabilities.push(p);
    const correct = answers() < p;
    // Only the first, unshared answer shift nudges untested neighbours.
    if (!tested.has(i))
      shifts.set(i, updateAbilityWith(prior, q, Number(correct)).mean - prior.mean);
    tested.set(i, updateAbilityWith(estimates[i]!, q, Number(correct)));
    memory[i] = fsrs.review(memory[i], correct ? "good" : "again", now, options.plannedRetention);
  }
  // As in #306 the held-out form only enters after the last choice.
  const recall = recallAt(examDate);
  const forms = [0, 1].map((track) =>
    theta.reduce((marks, _, i) => marks + (i % 2 === track ? chance(i, recall) : 0), 0),
  );
  return {
    picks,
    probabilities,
    forms,
    excluded,
    opportunities: slots * items.size,
    minutes: slots * settings.questionMinutes.worded,
  };
}

export function prerequisiteCell(settings: SelectorSettings, prior: Ability, cell: Cell) {
  function run(policy: Policy | "random") {
    const runs = Array.from({ length: 2 * rotations }, (_, i) =>
      reviewCourse(settings, prior, cell, i, policy),
    );
    const marks = runs.map((r, i) => r.forms[i % 2]!);
    return {
      marks,
      summary: {
        ...cell,
        policy,
        minutes: runs[0]!.minutes,
        excluded: runs.reduce((sum, r) => sum + r.excluded, 0),
        opportunities: runs.reduce((sum, r) => sum + r.opportunities, 0),
        marks: marks.reduce((a, b) => a + b, 0) / marks.length,
      },
    };
  }
  const trials = new Map<string, ReturnType<typeof run>>();
  const trial = (arm: Policy) => {
    const key = `${arm.c1}:${arm.a8}:${arm.guard}`;
    if (!trials.has(key)) trials.set(key, run(arm));
    return trials.get(key)!;
  };
  // Paired differences are in marks on the assigned six-mark paper.
  const delta = (a: number[], b: number[]) => a.map((x, i) => x - b[i]!);
  const base = trial(incumbent).marks;
  const random = run("random");
  const rows = [];
  for (const c1 of [0, 0.5, 1] as const) {
    for (const a8 of [true, false]) {
      for (const guard of [true, false]) {
        const arm = { c1, a8, guard };
        const { marks, summary } = trial(arm);
        const ownEffect = (strength: Policy["c1"]) =>
          delta(
            trial({ c1: strength, a8: true, guard }).marks,
            trial({ c1: strength, a8: false, guard }).marks,
          );
        rows.push({
          ...summary,
          vsIncumbent: pairedRates(delta(marks, base)),
          vsRandom: pairedRates(delta(marks, random.marks)),
          priorEffect: pairedRates(delta(marks, trial({ ...arm, c1: 0 }).marks)),
          productEffect: pairedRates(ownEffect(c1)),
          guardEffect: pairedRates(
            delta(trial({ ...arm, guard: true }).marks, trial({ ...arm, guard: false }).marks),
          ),
          interaction: pairedRates(delta(ownEffect(c1), ownEffect(0))),
        });
      }
    }
  }
  return { random: random.summary, rows };
}
