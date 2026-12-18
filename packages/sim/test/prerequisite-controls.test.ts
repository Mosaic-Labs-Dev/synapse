import {
  DEFAULT_OPTIONS,
  loadTunables,
  settingsFromTunables,
  startingAbility,
  type PickContext,
} from "@vanilla/core";
import { expect, it } from "vitest";
import {
  prerequisiteCell,
  prerequisiteGraph,
  reviewCourse,
  trueAnswer,
  wordedReviews,
} from "../src/prerequisite-controls.js";

const tunables = await loadTunables();
const settings = settingsFromTunables(tunables);
const prior = startingAbility(tunables);
const cell = { days: 3, truth: "product", wrongLinks: false } as const;
const base = { c1: 0, a8: true, guard: true } as const;

it("changes only the four tutor links below the roots", () => {
  const correct = prerequisiteGraph(false);
  const wrong = prerequisiteGraph(true);
  expect(wrong.parents).toEqual(correct.parents);
  expect(correct.tutor).toEqual(correct.parents);
  expect(wrong.tutor.slice(4, 8)).toEqual([[1], [0], [3], [2]]);
  expect(wrong.tutor.slice(8)).toEqual([
    [4, 5],
    [5, 4],
    [6, 7],
    [7, 6],
  ]);
  expect(wrong.tutor.slice(8)).toEqual(correct.tutor.slice(8));
});

it("varies the retrieval law without changing conditional skills", () => {
  const ability = [0.5, 0.5, 0.5];
  const recall = [0.25, 0.5, 1];
  expect(trueAnswer("product", 2, [0, 1], ability, recall)).toBe(1 / 64);
  expect(trueAnswer("shared", 2, [0, 1], ability, recall)).toBe(1 / 32);
  expect(trueAnswer("ability", 2, [0, 1], ability, recall)).toBe(0.5);
  for (const truth of ["product", "shared", "ability"] as const) {
    expect(trueAnswer(truth, 0, [], ability, recall)).toBe(1 / 8);
  }
});

it("removes A8 only from own marks while retaining one-hop credit and guard eligibility", () => {
  const { fsrs } = settings;
  const now = new Date("2027-05-12");
  const examDate = new Date("2027-05-15");
  const retention = DEFAULT_OPTIONS.plannedRetention;
  const memory = fsrs.review(undefined, "good", new Date("2027-05-11"), retention);
  const ids = ["0", "1", "2"];
  const ctx: PickContext = {
    now,
    examDate,
    settings: { ...settings, prerequisiteGuardrail: 0 },
    items: new Map(
      ids.map((id, i) => [
        id,
        {
          id,
          difficulty: 0,
          marks: 1,
          prerequisites: i ? [{ itemId: String(i - 1) }] : [],
          dependents: i < 2 ? [String(i + 1)] : [],
        },
      ]),
    ),
    beliefs: new Map(
      ids.map((id) => [id, { taught: true, memory, ability: { mean: 0, uncertainty: 1 } }]),
    ),
    focus: { gain: 1, accuracy: 1 },
    speedFactor: 1,
    options: {
      ...DEFAULT_OPTIONS,
      sampling: "mean",
      projection: "v0",
      teachingAndSwitchCosts: false,
    },
    random: () => {
      throw new Error("Resampled ability");
    },
  };
  // At theta = difficulty the chance given recall is 1/2. q is one
  // item's exam chance, d the change after a review, q*d the unlock.
  const p = fsrs.recallAt(memory, now);
  const q = 0.5 * fsrs.recallAt(memory, examDate);
  const after = (grade: "good" | "again") =>
    fsrs.recallAt(fsrs.review(memory, grade, now, retention), examDate);
  const d = 0.5 * (p * after("good") + (1 - p) * after("again")) - q;
  for (const a8 of [true, false]) {
    const choices = wordedReviews(ctx, a8);
    const gain = (id: string) => choices.find((c) => c.itemId === id)!.marksGained;
    expect(gain("0")).toBeCloseTo(d + q * d, 12);
    expect(gain("1")).toBeCloseTo((a8 ? q : 1) * d + q * d, 12);
    expect(gain("2")).toBeCloseTo((a8 ? q : 1) * d, 12);
    const strict = wordedReviews(
      { ...ctx, settings: { ...settings, prerequisiteGuardrail: 1 } },
      a8,
    );
    expect(strict.map((c) => c.itemId)).toEqual(["0"]);
  }
});

it("uses the chosen truth in practice and on both hidden forms", () => {
  const [product, shared, own] = (["product", "shared", "ability"] as const).map((truth) =>
    reviewCourse(settings, prior, { ...cell, truth }, 0, "random"),
  );
  // Item 11 needs both 6 and 7. All three memories start identically.
  for (const result of [product, shared, own]) expect(result!.picks[0]).toBe(11);
  expect(product!.probabilities[0]).toBeLessThan(shared!.probabilities[0]!);
  expect(shared!.probabilities[0]).toBeLessThan(own!.probabilities[0]!);
  expect(product!.picks).toEqual(shared!.picks);
  for (const i of [0, 1]) {
    expect(product!.forms[i]).toBeLessThan(shared!.forms[i]!);
    expect(shared!.forms[i]).toBeLessThan(own!.forms[i]!);
  }
});

it("counts item slots once, keeps repeats eligible and changes later picks under C1", () => {
  const trial = reviewCourse(settings, prior, cell, 0, base);
  expect(trial).toEqual(reviewCourse(settings, prior, cell, 0, base));
  expect(trial).toMatchObject({ minutes: 9, opportunities: 72, excluded: 7 });
  const strict = { ...settings, prerequisiteGuardrail: 1 };
  expect(reviewCourse(strict, prior, cell, 0, "random").excluded).toBe(8 * 6);
  expect(reviewCourse(strict, prior, cell, 0, { ...base, guard: false }).excluded).toBe(0);
  expect(reviewCourse(settings, prior, cell, 4, base).picks).toEqual([6, 3, 2, 0, 0, 1]);
  expect(reviewCourse(settings, prior, cell, 4, { ...base, c1: 1 }).picks).toEqual([
    6, 3, 2, 0, 7, 1,
  ]);
});

it("pairs all twelve controls against the same base and the same guarded random arm", () => {
  const { rows, random } = prerequisiteCell(settings, prior, cell);
  expect(rows).toHaveLength(12);
  const at = (c1: number, a8: boolean, guard: boolean) =>
    rows.find(
      ({ policy: p }) => p !== "random" && p.c1 === c1 && p.a8 === a8 && p.guard === guard,
    )!;
  const initial = at(0, true, true);
  expect(initial.vsIncumbent).toEqual({ delta: 0, se: 0, interval: null });
  expect(initial.excluded).toBe(178);
  expect(random.excluded).toBe(206);
  for (const row of rows) {
    const p = row.policy;
    if (p === "random") throw new Error("Duplicate random comparator");
    expect(row.opportunities).toBe(2304);
    if (!p.guard) expect(row.excluded).toBe(0);
    const product = (strength: number) =>
      at(strength, true, p.guard).marks - at(strength, false, p.guard).marks;
    expect(row.vsIncumbent.delta).toBeCloseTo(row.marks - initial.marks, 12);
    expect(row.vsRandom.delta).toBeCloseTo(row.marks - random.marks, 12);
    expect(row.productEffect.delta).toBeCloseTo(product(p.c1), 12);
    expect(row.priorEffect.delta).toBeCloseTo(row.marks - at(0, p.a8, p.guard).marks, 12);
    expect(row.guardEffect.delta).toBeCloseTo(
      at(p.c1, p.a8, true).marks - at(p.c1, p.a8, false).marks,
      12,
    );
    expect(row.interaction.delta).toBeCloseTo(product(p.c1) - product(0), 12);
  }
});
