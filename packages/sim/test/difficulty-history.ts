// Offline two-rating diagnostic for #246. See docs/research/246-difficulty-history.md.
import assert from "node:assert/strict";
import { expectedChanceCorrect, loadTunables } from "@vanilla/core";
import { seeded } from "../src/random.js";

type Pair = [number, number]; // Easier and harder rating, in that order.
type Fit = Pair | "boundary" | "unidentified";
const methods = ["raw", "constant", "rate", "offset", "slope"] as const;
const scenarios = ["null", "shift", "spread", "repeat", "drift", "selected"] as const;
const sizes = [16, 256];
const repetitions = 4096;
const comparisons = (methods.length - 1) * sizes.length ** 2; // Per scenario and format.
const alpha = 0.05; // Illustrative two-sided level only. See C72.
const discrimination = (await loadTunables()).number("C13");
assert.equal(discrimination, 1);

function probabilities(guessing: number, shift = 0, slope = 1): Pair {
  const at = (rating: number) =>
    expectedChanceCorrect(
      { mean: 0, uncertainty: 0 },
      { difficulty: shift + slope * rating, guessing, discrimination },
    );
  return [at(-Math.LN2), at(Math.LN2)];
}

// Fresh contiguous blocks avoid overlap between nearby generator states.
const draw = seeded(246);
const block = () => Array.from({ length: Math.max(...sizes) }, draw);
const histories = Array.from({ length: repetitions }, () => ({ train: block(), test: block() }));

function sample(draws: number[], n: number, p: Pair, copies: number, selected = false) {
  const trials: Pair = [0, 0];
  const hits: Pair = [0, 0];
  for (let session = 0; session < n / copies; session++) {
    const band = selected || session % 2 === 0 ? 0 : 1;
    trials[band] += copies;
    if (draws[session]! < p[band]) hits[band] += copies;
  }
  return { trials, hits };
}

// x = exp(-offset). The derivative in x has the sign of this polynomial
// for x > 0. Its only possible interior root is a maximum (proof in the note).
function offset([a, b]: Pair, [u, v]: Pair, g: number): Fit {
  const score = (x: number) =>
    (a * (x + 0.5) - u * (x + 0.5 * g)) * (x + 2 * g) * (x + 2) +
    (b * (x + 2) - v * (x + 2 * g)) * (x + 0.5 * g) * (x + 0.5);
  if (a + b === u + v || (g === 0 ? a + b === 0 : score(0) <= 0)) return "boundary";
  // At x = 1 the score is exact in binary. Preserve ties with raw C4.
  if (score(1) === 0) return probabilities(g);
  let left = 0;
  let right = 1;
  while (score(right) > 0) right *= 2;
  assert.ok(Number.isFinite(right));
  for (;;) {
    const mid = (left + right) / 2;
    if (mid === left || mid === right) break;
    if (score(mid) > 0) left = mid;
    else right = mid;
  }
  return probabilities(g, -Math.log(right));
}

function fit(
  raw: Pair,
  g: number,
  { hits, trials }: ReturnType<typeof sample>,
): Record<(typeof methods)[number], Fit> {
  const rate = (hits[0] + hits[1]) / (trials[0] + trials[1]);
  const interior = (p: number, floor: number) => p > floor && p < 1;
  let slope: Fit = "unidentified";
  if (!trials.includes(0)) {
    const byBand: Pair = [hits[0] / trials[0], hits[1] / trials[1]];
    slope = byBand.every((p) => interior(p, g)) ? byBand : "boundary";
  }
  return {
    raw,
    constant: interior(rate, g) ? [rate, rate] : "boundary",
    rate: interior(rate, 0) ? [rate, rate] : "boundary",
    offset: offset(hits, trials, g),
    slope,
  };
}

// Check the scale, boundary optima (#221), lack of support and an exact fit.
assert.deepEqual(probabilities(0), [2 / 3, 1 / 3]);
assert.deepEqual(probabilities(1 / 4), [3 / 4, 1 / 2]);
assert.equal(offset([1, 0], [5, 0], 1 / 4), "boundary");
assert.equal(offset([2, 0], [8, 0], 1 / 4), "boundary");
assert.equal(offset([3, 3], [3, 3], 0), "boundary");
assert.deepEqual(offset([6, 0], [8, 0], 1 / 4), probabilities(1 / 4));
assert.deepEqual(offset([5, 2], [10, 10], 0), probabilities(0, Math.LN2));
assert.equal(fit(probabilities(0), 0, { hits: [2, 0], trials: [3, 0] }).slope, "unidentified");

function loss(p: Pair, y: Pair): number {
  const at = (i: 0 | 1) => -y[i] * Math.log(p[i]) - (1 - y[i]) * Math.log1p(-p[i]);
  return (at(0) + at(1)) / 2;
}

// Each independent session contributes one of two paired log-loss differences.
function radius(raw: Pair, p: Pair, sessions: number): number {
  const range = (i: 0 | 1) => Math.log(p[i] / raw[i]) - Math.log((1 - p[i]) / (1 - raw[i]));
  return Math.sqrt(
    ((range(0) ** 2 + range(1) ** 2) * Math.log((2 * comparisons) / alpha)) / (4 * sessions),
  );
}

function stats() {
  return {
    valid: 0,
    boundary: 0,
    unidentified: 0,
    loss: 0,
    gain: 0,
    easyGap: 0,
    hardGap: 0,
    positive: 0,
    falseWins: 0,
    missed: 0,
    guardedFalse: 0,
    guardedMissed: 0,
    outside: 0,
  };
}

console.log(["floor", "case", "fit", "test", "method", ...Object.keys(stats())].join("\t"));
for (const g of [0, 1 / 4]) {
  const raw = probabilities(g);
  for (const scenario of scenarios) {
    const earlier =
      scenario === "null"
        ? raw
        : scenario === "spread"
          ? probabilities(g, 0, 2)
          : probabilities(g, Math.LN2);
    const later = scenario === "drift" ? probabilities(g, -Math.LN2) : earlier;
    const copies = scenario === "repeat" ? 2 : 1;
    for (const n of sizes) {
      for (const m of sizes) {
        const rows = methods.map((method) => ({ method, counts: stats() }));
        for (const { train, test } of histories) {
          const history = sample(train, n, earlier, copies, scenario === "selected");
          const forecasts = fit(raw, g, history);
          const { hits, trials } = sample(test, m, later, copies);
          assert.equal(trials[0], trials[1]);
          const y: Pair = [hits[0] / trials[0], hits[1] / trials[1]];
          for (const { method, counts: s } of rows) {
            const p = forecasts[method];
            if (typeof p === "string") {
              s[p]++;
              continue;
            }
            assert.ok(p.every((prob) => prob > 0 && prob < 1));
            const heldOutLoss = loss(p, y);
            const observed = loss(raw, y) - heldOutLoss;
            const expected = loss(raw, later) - loss(p, later);
            const width = radius(raw, p, m / copies);
            const better = expected > Number.EPSILON;
            const wins = observed > Number.EPSILON;
            const guarded = observed - width > Number.EPSILON;
            if (scenario === "null") assert.ok(!better);
            s.valid++;
            s.loss += heldOutLoss;
            s.gain += observed;
            s.easyGap += p[0] - y[0];
            s.hardGap += p[1] - y[1];
            s.positive += Number(better);
            s.falseWins += Number(wins && !better);
            s.missed += Number(!wins && better);
            s.guardedFalse += Number(guarded && !better);
            s.guardedMissed += Number(!guarded && better);
            s.outside += Number(Math.abs(observed - expected) > width + Number.EPSILON);
          }
        }
        for (const { method, counts: s } of rows) {
          assert.equal(s.valid + s.boundary + s.unidentified, repetitions);
          const fields = Object.entries(s).map(([key, value]) =>
            ["loss", "gain", "easyGap", "hardGap"].includes(key)
              ? s.valid
                ? (value / s.valid).toFixed(6)
                : "NA"
              : value,
          );
          console.log([g, scenario, n, m, method, ...fields].join("\t"));
        }
      }
    }
  }
}
