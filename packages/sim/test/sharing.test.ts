import { loadTunables, settingsFromTunables, startingAbility } from "@synapse/core";
import { expect, it } from "vitest";
import {
  arms,
  calibration,
  draw,
  forecast,
  guess,
  layout,
  pairedRates,
  practice,
  rotations,
  routes,
} from "../src/sharing.js";

const tunables = await loadTunables();
const settings = settingsFromTunables(tunables);
const prior = startingAbility(tunables);
const world = { mean: -1, student: 0.5, topic: 0.5, item: 0.8, rho: 0.5 };
const graph = layout("first", "none");
const record = draw(graph, world, 0, settings.discrimination);

it("changes only tutor links and preserves topic pairs and degrees", () => {
  for (const swap of ["none", "first", "both"] as const) {
    const g = layout("first", swap);
    expect(draw(g, world, 0, settings.discrimination)).toEqual(record);
    expect(g.tutor.flat().sort()).toEqual(g.parents.flat().sort());
    expect(g.tutor.map((ps) => ps.map((p) => g.topics[p]))).toEqual(
      g.parents.map((ps) => ps.map((p) => g.topics[p])),
    );
    expect(g.tutor.filter(([p], i) => p !== g.parents[i]![0])).toHaveLength(
      { none: 0, first: 4, both: 8 }[swap],
    );
  }
  // Swapping the two tracks twice restores the two-hop source.
  expect(routes(layout("both", "both"), "H")).toEqual(routes(layout("both", "none"), "H"));
});

it("counts an overlapping source once and fades only the separate second hop", () => {
  const weights = routes(graph, "TDH")[8]!;
  expect([weights[0], weights[4], weights[8]]).toEqual([0.5, 1, 0]);
  const seen = new Map([
    [0, 1],
    [4, 1],
  ]);
  expect(guess(prior, seen, weights, 1)).toEqual({ ...prior, mean: prior.mean + 0.75 });
  expect(routes(layout("neither", "none"), "TDH")).toEqual(routes(layout("neither", "none"), "T"));
});

it("never sees the answer it forecasts and leaves all untested SDs alone", () => {
  for (const arm of arms) {
    const weights = routes(graph, arm);
    const before = forecast(record, prior, weights, 1);
    const flipped = record.answers.map((y, i) => (i < 8 ? y : !y));
    const after = forecast({ ...record, answers: flipped }, prior, weights, 1);
    expect(before.slice(0, 9).map((x) => x.p)).toEqual(after.slice(0, 9).map((x) => x.p));
    expect(before.every((x) => x.sd === prior.uncertainty)).toBe(true);
    expect(before.map((x) => x.y)).toEqual(record.answers.map(Number));
  }
});

it("never selects a tested item again and cannot see the held-out track", () => {
  for (const arm of arms) {
    const weights = routes(graph, arm);
    const a = practice(record, prior, weights, 1, settings, 0);
    const b = practice(record, prior, weights, 1, settings, 1);
    expect(a.selected).toEqual(b.selected);
    expect(new Set(a.selected).size).toBe(record.theta.length / 2);
    expect(a.minutes).toBe((record.theta.length / 2) * settings.questionMinutes.worded);
    expect(Number.isFinite(a.rate)).toBe(true);
  }
});

it("scores just the assigned track with the expected gain from wrong answers", () => {
  // One tied pair, one worded practice slot. At theta = difficulty = 0 both
  // start at p = 1/2. Only item 0 gains B9 × B22 × (p + (1 − p) × C62)
  // = 0.1 × 1 × (0.5 + 0.5 × 0.5) = 0.075 logits in 1.5 minutes (B3).
  const pair = { theta: [0, 0], answers: [false, true], q: record.q, order: [0, 1] };
  const none = [
    [0, 0],
    [0, 0],
  ];
  const trained = practice(pair, prior, none, 0, settings, 0);
  const untouched = practice(pair, prior, none, 0, settings, 1);
  const after = 1 / (1 + Math.exp(-0.075));
  expect(trained.selected).toEqual([0]);
  expect(trained.rate).toBeCloseTo(after / 1.5, 12);
  expect(untouched.rate).toBeCloseTo(0.5 / 1.5, 12);
  expect(trained.averageGainRate).toBeCloseTo((after - 0.5) / (2 * 1.5), 12);
});

it("uses calibration groups and whole rotations rather than individual rates", () => {
  expect(
    calibration([
      { p: 0.25, y: 1 },
      { p: 0.75, y: 0 },
    ]),
  ).toBe(0.75);
  const rows = Array.from({ length: rotations }, (_, k) => [k - 1, k + 1]).flat();
  const { delta, se, interval } = pairedRates(rows);
  expect(delta).toBe((rotations - 1) / 2);
  expect(se).toBeCloseTo(Math.sqrt((rotations + 1) / 12), 12);
  expect(interval![0]).toBeCloseTo(delta - 2.13145 * se, 5);
  expect(pairedRates(rows.map(() => 0)).interval).toBeNull();
  expect(() => pairedRates(rows.slice(1))).toThrow(/complete/);
  expect(() => pairedRates(rows.map(() => NaN))).toThrow(/complete/);
});

it("cancels accidental track allocation when all skills have identical ability", () => {
  const same = draw(graph, { ...world, topic: 0, item: 0 }, 0, settings.discrimination);
  const gains = arms.map(
    (arm) => practice(same, prior, routes(graph, arm), 1, settings, 0).averageGainRate,
  );
  expect(new Set(gains).size).toBe(1);
});
