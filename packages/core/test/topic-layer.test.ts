import { describe, expect, it } from "vitest";
import { loadTunables, sharedAbilities, startingAbility, updateAbilityWith } from "../src/index.js";
import type { Ability } from "../src/index.js";

// B2 and C1 are unset in tunables.yaml (#306). The values below are synthetic
// test inputs that switch the layers on, not proposed settings.
const defaults = await loadTunables();
const B1 = defaults.number("B1");
function withValues(values: Record<string, number>) {
  let overrides = {};
  for (const [id, value] of Object.entries(values)) {
    overrides = defaults.withOverride(overrides, id, "manual", value);
  }
  return defaults.forStudent(overrides);
}

const items = [
  { id: "area", topicId: "rectangles" },
  { id: "perimeter", topicId: "rectangles" },
  { id: "diagonal", topicId: "rectangles" },
  { id: "volume", topicId: "cuboids" },
  { id: "units" },
];
const edges = [
  { from: "area", to: "volume" },
  { from: "area", to: "perimeter" },
];
const free = { difficulty: 0, discrimination: 1, guessing: 0 };
const answered = (score: number): Ability =>
  updateAbilityWith(startingAbility(defaults), free, score);

/** The same model by the explicit route: each item's likelihood, then normal-normal. */
function reference(direct: Ability[], b2: number) {
  const v1 = B1 * B1;
  const sites = direct.map((a) => {
    const precision = 1 / a.uncertainty ** 2 - 1 / v1;
    return { y: a.mean / a.uncertainty ** 2 / precision, v: 1 / precision };
  });
  let precision = 1 / (b2 * b2);
  let info = 0;
  for (const s of sites) {
    precision += 1 / (s.v + v1);
    info += s.y / (s.v + v1);
  }
  return { sites, mean: info / precision, sd: 1 / Math.sqrt(precision) };
}

describe("topic layer (ADR-0010, #59)", () => {
  it("leaves every estimate unchanged while B2 and C1 are unset", () => {
    expect(defaults.sourceOf("B2")).toBe("unset");
    expect(defaults.sourceOf("C1")).toBe("unset");
    const direct = { area: answered(1) };
    const shared = sharedAbilities(items, edges, direct, defaults);
    expect(shared.topics).toEqual({});
    expect(shared.items.area).toEqual(direct.area);
    for (const id of ["perimeter", "diagonal", "volume", "units"]) {
      expect(shared.items[id]).toEqual(startingAbility(defaults));
    }
  });

  it("starts topics and items at 0 with wide uncertainty without evidence (A9, ADR-0057)", () => {
    const t = withValues({ B2: 1, C1: 0.5 });
    const shared = sharedAbilities(items, edges, {}, t);
    expect(shared.topics.rectangles).toEqual({ mean: 0, uncertainty: 1 });
    expect(shared.topics.cuboids).toEqual({ mean: 0, uncertainty: 1 });
    for (const item of items) {
      const a = shared.items[item.id]!;
      expect(a.mean).toBe(0);
      expect(a.uncertainty).toBeGreaterThanOrEqual(B1);
    }
    expect(shared.items.area!.uncertainty).toBeCloseTo(Math.sqrt(B1 ** 2 + 1), 12);
    expect(shared.items.units).toEqual(startingAbility(t));
  });

  it("estimates the topic level with its uncertainty from tested items", () => {
    const t = withValues({ B2: 1 });
    const direct = { area: answered(1), perimeter: answered(0.6) };
    const shared = sharedAbilities(items, [], direct, t);
    const ref = reference([direct.area, direct.perimeter], 1);
    expect(shared.topics.rectangles!.mean).toBeCloseTo(ref.mean, 12);
    expect(shared.topics.rectangles!.uncertainty).toBeCloseTo(ref.sd, 12);
    expect(shared.topics.rectangles!.uncertainty).toBeLessThan(1);
    expect(shared.topics.cuboids).toEqual({ mean: 0, uncertainty: 1 });
  });

  it("shifts an untested item's starting mean but keeps it at least B1 wide (ADR-0038)", () => {
    const t = withValues({ B2: 1 });
    const direct = { area: answered(1), perimeter: answered(1) };
    const shared = sharedAbilities(items, [], direct, t);
    const diagonal = shared.items.diagonal!;
    const topic = shared.topics.rectangles!;
    expect(diagonal.mean).toBeGreaterThan(0);
    expect(diagonal.mean).toBeCloseTo(topic.mean, 12);
    expect(diagonal.uncertainty).toBeCloseTo(Math.sqrt(B1 ** 2 + topic.uncertainty ** 2), 12);
    expect(diagonal.uncertainty).toBeGreaterThan(B1);
    // Another topic is untouched.
    expect(shared.items.volume!.mean).toBe(0);
  });

  it("pulls a tested item towards the rest of its topic", () => {
    const t = withValues({ B2: 1 });
    const direct = { area: answered(1) };
    const alone = sharedAbilities(items, [], direct, t).items.area!;
    // A wrong answer elsewhere in the topic pulls area down; a right one pulls it up.
    const wrong = sharedAbilities(items, [], { ...direct, perimeter: answered(0) }, t);
    const right = sharedAbilities(items, [], { ...direct, perimeter: answered(1) }, t);
    expect(wrong.items.area!.mean).toBeLessThan(alone.mean);
    expect(right.items.area!.mean).toBeGreaterThan(alone.mean);
    expect(right.items.area!.uncertainty).toBeLessThan(alone.uncertainty);

    // With one tested item the rest of the topic is just the topic prior.
    const [site] = reference([direct.area], 1).sites;
    const prior = 1 / (B1 ** 2 + 1);
    const precision = prior + 1 / site!.v;
    expect(alone.mean).toBeCloseTo(site!.y / site!.v / precision, 12);
    expect(alone.uncertainty).toBeCloseTo(1 / Math.sqrt(precision), 12);
    // Sharing with the topic level adds width relative to the item alone: the
    // B2 prior widens what the item's ability could be.
    expect(alone.uncertainty).toBeGreaterThan(direct.area.uncertainty);
  });

  it("nudges by C1 times the mean shift of tested direct prerequisites", () => {
    const t = withValues({ C1: 0.5 });
    const direct = { area: answered(1) };
    const shared = sharedAbilities(items, edges, direct, t);
    expect(shared.items.volume!.mean).toBeCloseTo(0.5 * direct.area.mean, 12);
    expect(shared.items.volume!.uncertainty).toBe(B1);
    // Without the topic layer a same-topic prerequisite also nudges.
    expect(shared.items.perimeter!.mean).toBeCloseTo(0.5 * direct.area.mean, 12);
    // Not a prerequisite: no nudge.
    expect(shared.items.diagonal!.mean).toBe(0);
  });

  it("counts a same-topic prerequisite once, through the topic layer", () => {
    const t = withValues({ B2: 1, C1: 0.5 });
    const direct = { area: answered(1) };
    const shared = sharedAbilities(items, edges, direct, t);
    // perimeter's prerequisite is in its topic, so it moves only as diagonal does.
    expect(shared.items.perimeter).toEqual(shared.items.diagonal);
    // volume is in another topic: its topic is untested, and the edge nudges it.
    expect(shared.items.volume!.mean).toBeCloseTo(0.5 * direct.area.mean, 12);
  });

  it("never passes on an inherited shift and never nudges a tested item by an edge", () => {
    const t = withValues({ C1: 1 });
    const chain = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const links = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ];
    const shared = sharedAbilities(chain, links, { a: answered(1) }, t);
    expect(shared.items.b!.mean).toBeCloseTo(answered(1).mean, 12);
    expect(shared.items.c!.mean).toBe(0);
    const tested = sharedAbilities(chain, links, { a: answered(1), b: answered(0) }, t);
    expect(tested.items.b).toEqual(answered(0));
  });

  it("rejects invalid direct estimates", () => {
    expect(() =>
      sharedAbilities(items, [], { area: { mean: Number.NaN, uncertainty: 1 } }, defaults),
    ).toThrow(RangeError);
  });
});
