import {
  expectedChanceCorrect,
  loadTunables,
  settingsFromTunables,
  startingAbility,
  updateAbilityWith,
} from "@synapse/core";
import { describe, expect, it } from "vitest";
import { reductionRate, trial } from "../src/placement-study.js";
import { placementWorld } from "../src/placement-world.js";

const t = await loadTunables();
const settings = settingsFromTunables(t);
const { low, high } = t.get<{ low: number; high: number }>("C6");
const prior = startingAbility(t);
const config = {
  seed: 307,
  width: prior.uncertainty,
  slots: 2 * high,
  cap: low,
  connected: false,
  share: true,
  feedback: false,
};
const world = placementWorld(t, config.seed, "matched", config.slots);
const minutes = settings.questionMinutes.worded;

describe("equal-time placement comparison", () => {
  it("integrates both possible answers before observing either", () => {
    const q = {
      difficulty: world.map[0]!.difficulty,
      discrimination: settings.discrimination,
      guessing: 0,
    };
    // Equality stops this policy even though another item offers more information.
    const floor = reductionRate(prior, q, minutes);
    expect(trial(world, settings, { ...config, floor })).toMatchObject({
      length: 0,
      censored: false,
      missedAlternative: true,
    });
    const p = expectedChanceCorrect(prior, q);
    const reduction = [0, 1].reduce(
      (sum, y) =>
        sum +
        (y ? p : 1 - p) *
          (prior.uncertainty ** 2 - updateAbilityWith(prior, q, y).uncertainty ** 2),
      0,
    );
    expect(reductionRate(prior, q, minutes)).toBeCloseTo(reduction / minutes);
    expect(() => reductionRate(prior, q, 0)).toThrow(RangeError);
  });
  it("keeps the shuffled tie order and prioritises advanced items only in the connected arm", () => {
    const plain = trial(world, settings, config);
    expect(plain.path.slice(0, low)).toEqual(world.map.slice(0, low).map((i) => i.id));
    const connected = trial(world, settings, { ...config, connected: true });
    const advanced = world.map.filter((i) => i.prerequisites.length);
    expect(connected.path.slice(0, advanced.length)).toEqual(advanced.map((i) => i.id));
    expect(new Set(connected.path.slice(0, low)).size).toBe(low);
  });
  it("spends every remaining slot on practice and distinguishes an immediate stop from censoring", () => {
    const direct = trial(world, settings, { ...config, cap: 0 });
    const stopped = trial(world, settings, { ...config, floor: prior.uncertainty ** 2 / minutes });
    const capped = trial(world, settings, { ...config, floor: 0 });
    expect(stopped).toEqual({ ...direct, censored: false, missedAlternative: false });
    expect(capped).toEqual({ ...trial(world, settings, config), censored: true });
    expect(capped.length).toBe(low);
    for (const run of [direct, stopped, capped]) {
      expect(run.minutes).toBe(config.slots * minutes);
      expect(run.path).toHaveLength(config.slots);
    }
    expect(() => trial(world, settings, { ...config, slots: low - 1 })).toThrow(RangeError);
  });
  it("holds direct answers fixed across hidden graph changes and never mutates the learner", () => {
    const before = new Map(world.student.theta);
    const other = placementWorld(t, config.seed, "wrong-prerequisites", config.slots);
    const a = trial(world, settings, config);
    const b = trial(other, settings, config);
    expect({ ...b, marks: a.marks }).toEqual(a);
    expect(a.marks).not.toBe(b.marks);
    expect(world.student.theta).toEqual(before);
    expect(trial(world, settings, config)).toEqual(a);
  });
  it("can separate testing from teaching with identical diagnostic responses", () => {
    const testing = { ...config, slots: low };
    const a = trial(world, settings, testing);
    const b = trial(world, settings, { ...testing, feedback: true });
    expect(b.path).toEqual(a.path);
    expect(b.marks).toBeGreaterThan(a.marks);
  });
});
