// #339. One ambiguous item on an existing memory. These are shadow forecasts only.
import { DEFAULT_OPTIONS, type Fsrs, type FsrsState } from "@synapse/core";
import { PowerLawMemory, ScaledFsrsMemory } from "./students.js";

const day = 24 * 60 * 60 * 1000;
const retention = DEFAULT_OPTIONS.plannedRetention;

export function forecasts(fsrs: Fsrs, prior: FsrsState, attempt: Date, probe: Date, share: number) {
  if (!(share > 0 && share < 1)) throw new RangeError("Expected partial credit");
  if (!prior.lastReview || !(new Date(prior.lastReview) <= attempt && attempt < probe)) {
    throw new RangeError("Expected an existing memory, attempt and later probe");
  }

  // Evaluate both possible rubric verdicts. With no criterion, withhold the
  // grade and retain the original clock. Never infer the verdict from share.
  const review = (grade: "good" | "again" | "hard") =>
    fsrs.recallAt(fsrs.review(prior, grade, attempt, retention), probe);
  const pass = review("good");
  const fail = review("again");
  const defer = fsrs.recallAt(prior, probe);
  const fractional = share * pass + (1 - share) * fail;
  return { pass, fail, absent: defer, fractional, defer, hard: review("hard") };
}

// Expected Brier loss minus the irreducible q(1-q) on this same binary probe.
// For discount weight w, forecast D + w(F-D) has excess loss
// defer + linear*w + quadratic*w². Score the mixture, not a random draw.
export function excessLoss(p: ReturnType<typeof forecasts>, q: number) {
  const excess = (forecast: number) => (forecast - q) ** 2;
  const delta = p.fractional - p.defer;
  return {
    pass: excess(p.pass),
    fail: excess(p.fail),
    absent: excess(p.absent),
    fractional: excess(p.fractional),
    defer: excess(p.defer),
    hard: excess(p.hard),
    linear: 2 * (p.defer - q) * delta,
    quadratic: delta ** 2,
  };
}

export function comparePartialRecall(fsrs: Fsrs) {
  // #166 dates. C41 clocks match makeStudent in students.ts. Only four
  // distinct memory laws, since changing prerequisites alone has no effect here.
  const start = new Date("2026-01-01T09:00Z");
  const attempt = new Date(start.getTime() + 3 * day);
  const prior = fsrs.review(undefined, "good", start, retention);
  const models = {
    matched: new ScaledFsrsMemory(fsrs, 1, start.getTime()),
    fast: new ScaledFsrsMemory(fsrs, 2, start.getTime()),
    slow: new ScaledFsrsMemory(fsrs, 0.5, start.getTime()),
    power: new PowerLawMemory(),
  };

  const results = [];
  // Core FSRS test delays plus #166's week. Half credit is the midpoint.
  // The marking-result test supplies the three-quarter example and its complement.
  const example = 0.75;
  for (const delay of [0.01, 1, 7, 30]) {
    const probe = new Date(attempt.getTime() + delay * day);
    for (const [model, memory] of Object.entries(models)) {
      for (const effect of ["again", "none", "hard", "good"] as const) {
        const first = memory.start(start);
        const actual = effect === "none" ? first : memory.review(first, effect, attempt);
        const q = memory.recall(actual, probe);
        for (const share of [1 - example, 1 / 2, example]) {
          const p = forecasts(fsrs, prior, attempt, probe, share);
          results.push({ delay, model, effect, q, share, p, loss: excessLoss(p, q) });
        }
      }
    }
  }
  return results;
}
