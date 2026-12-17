// #490. Compare the distributions of post-update actions.
import {
  DEFAULT_OPTIONS,
  loadTunables,
  scoreCandidates,
  settingsFromTunables,
  standardNormal,
  startingAbility,
  updateAbilityWith,
  type Ability,
  type Candidate,
  type CourseItem,
  type PickContext,
} from "@synapse/core";
import { expect, it } from "vitest";
import { seeded } from "../src/random.js";

const tunables = await loadTunables();
const settings = settingsFromTunables(tunables);
const prior = startingAbility(tunables);
const question = { difficulty: 0, discrimination: settings.discrimination, guessing: 0 };

function item(id: string, links: Partial<CourseItem> = {}): CourseItem {
  return { id, marks: 1, difficulty: 0, prerequisites: [], dependents: [], ...links };
}

// Same clock as core/test/score.test.ts. Isolate the belief update on root.
function context(root: Ability, items = [item("root"), item("other")]): PickContext {
  return {
    now: new Date("2026-12-01T09:00:00Z"),
    examDate: new Date("2026-12-22T09:00:00Z"),
    items: new Map(items.map((i) => [i.id, i])),
    beliefs: new Map(
      items.map(({ id }) => [
        id,
        { taught: id !== "other", ability: id === "root" ? root : prior },
      ]),
    ),
    speedFactor: 1,
    focus: { gain: 1, accuracy: 1 },
    settings,
    options: DEFAULT_OPTIONS,
    random: () => {
      throw new Error("Unexpected draw");
    },
  };
}

// Inject by ID through the existing point-estimate path. All candidates,
// including ones that lost or were ineligible before, compete again.
function rescore(ctx: PickContext, noise: Map<string, number>) {
  const beliefs = new Map(ctx.beliefs);
  for (const [id, belief] of beliefs) {
    const z = noise.get(id);
    if (z === undefined) throw new Error("Missing noise for " + id);
    const { mean, uncertainty } = belief.ability;
    beliefs.set(id, { ...belief, ability: { mean: mean + uncertainty * z, uncertainty } });
  }
  return scoreCandidates({ ...ctx, beliefs, options: { ...ctx.options, sampling: "mean" } });
}

function action({ itemId, questionFormat, lessonFormat }: Candidate) {
  return [itemId, questionFormat, lessonFormat].join("/");
}

function histogram(actions: string[]) {
  const counts = new Map<string, number>();
  for (const a of actions) counts.set(a, (counts.get(a) ?? 0) + 1);
  return counts;
}

// Finite regression for #490. Independently enumerate all
// four-bit seeds per item. Each Box–Muller call consumes two uniforms.
const seeds = Array.from({ length: 2 ** 4 }, (_, i) => i);
const vectors = seeds.flatMap((a) =>
  seeds.map((b) => {
    const noise = new Map([
      ["other", standardNormal(seeded(b))],
      ["root", standardNormal(seeded(a))],
    ]);
    return { a, b, noise, prepared: rescore(context(prior), noise)[0]! };
  }),
);

it.each([
  { answer: 0, freshRoots: 139, selectedRoots: 127 },
  { answer: 1, freshRoots: 203, selectedRoots: 140 },
])(
  "matches fresh Thompson actions after root scores $answer",
  ({ answer, freshRoots, selectedRoots }) => {
    const updated = context(updateAbilityWith(prior, question, answer));
    const stored = vectors.map(({ noise }) => rescore(updated, noise));
    // Fresh sampling never consults the prepared action or its stored z.
    // Couple corresponding points to compare every candidate score too.
    const fresh = vectors.map(({ a, b }, i) => {
      const root = seeded(a),
        other = seeded(b);
      const uniforms = [root(), root(), other(), other()];
      const scored = scoreCandidates({ ...updated, random: () => uniforms.shift()! });
      expect(scored).toEqual(stored[i]);
      return action(scored[0]!);
    });
    const winners = stored.map((cs) => action(cs[0]!));
    expect(histogram(winners)).toEqual(histogram(fresh));

    // Reusing old theta would keep the pre-update histogram, since all
    // other inputs are fixed. Conditioning on a prepared winner also fails.
    expect(histogram(vectors.map((v) => action(v.prepared)))).not.toEqual(histogram(fresh));
    const selected = winners.filter((_, i) => vectors[i]!.prepared.itemId === "root");
    const roots = (actions: string[]) => actions.filter((a) => a.startsWith("root/")).length;
    // Reproduce the finite fixture counts in the #490 research note.
    expect([fresh.length, roots(fresh), selected.length, roots(selected)]).toEqual([
      256,
      freshRoots,
      163,
      selectedRoots,
    ]);
    // Under independent fresh redraws each selected history has the full
    // fresh distribution. Compare the two rates by exact cross products.
    expect(roots(selected) * fresh.length).not.toBe(roots(fresh) * selected.length);
  },
);

it("loses per-item coupling on seed replay when C39 opens, even with C38", () => {
  const items = [
    item("child", { prerequisites: [{ itemId: "root" }] }),
    item("other"),
    item("root", { dependents: ["child"] }),
  ];
  // A single witness to a changed action. First the child's
  // guard draws root. It skips child, then other draws second, and C38
  // reads child third while scoring root. After the update child draws
  // second instead, so replaying the same stream moves other to third.
  const seed = 199;
  const rng = seeded(seed);
  const noise = new Map(["root", "other", "child"].map((id) => [id, standardNormal(rng)]));
  const before = context(prior, items);
  const after = context(updateAbilityWith(prior, question, 1), items);
  const original = scoreCandidates({ ...before, random: seeded(seed) });
  const replayed = scoreCandidates({ ...after, random: seeded(seed) });
  const keyed = rescore(after, noise);
  expect(rescore(before, noise)).toEqual(original);
  const chance = (cs: Candidate[], id: string) =>
    cs.find((c) => c.itemId === id && c.questionFormat === "worded")?.chanceRightNow;
  expect(chance(original, "child")).toBeUndefined();
  expect(chance(keyed, "child")).toBeDefined();
  expect(chance(replayed, "child")).toBeDefined();
  expect(chance(keyed, "other")).toBe(chance(original, "other"));
  expect(chance(replayed, "other")).not.toBe(chance(original, "other"));
  expect(action(keyed[0]!)).not.toBe(action(replayed[0]!));
});
