// #460. Isolate the window in ADR-0046 with one equal-cost practice slot a day.
// Study on day d precedes the day d+1 assessment. Probes never update the learner.
import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  STARTING_ABILITY_MEAN,
  type FsrsState,
  type SelectorSettings,
} from "@vanilla/core";
import { mixSeed, normal, seeded } from "./random.js";
import { PowerLawMemory, ScaledFsrsMemory, type MemoryState } from "./students.js";

const dayMs = 24 * 60 * 60 * 1000;
const start = Date.parse("2023-01-09T00:00:00Z");
const at = (day: number) => new Date(start + day * dayMs);
const horizons = [30, 90, 365] as const; // C44
type Dates = { first: number; last: number };
export type ExamWindow = (typeof horizons)[number] | Dates;
const MODELS = ["matched", "fast", "slow", "power"] as const;
type Model = (typeof MODELS)[number];
type Config = { days: number; items: number; seed: number; model: Model };

function checkDates({ first, last }: Dates) {
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first) {
    throw new RangeError("Expected an inclusive range of future assessment days");
  }
}

/** Day offsets from the start. Condition a reported range on the exam still being ahead. */
export function forecastWindow(policy: ExamWindow, day: number): Dates {
  if (!Number.isSafeInteger(day) || day < 0) throw new RangeError("Invalid study day");
  if (typeof policy === "number") {
    if (!horizons.includes(policy)) throw new RangeError("Unknown rolling horizon");
    return { first: day + 1, last: day + policy };
  }
  checkDates(policy);
  if (day >= policy.last) throw new RangeError("The calendar window has expired");
  return { first: Math.max(day + 1, policy.first), last: policy.last };
}

/** No evaluation date enters this policy. A longer run has exactly the same prefix. */
export function studyWindow(settings: SelectorSettings, policy: ExamWindow, config: Config) {
  const { days, items, seed, model } = config;
  if (![days, items].every((n) => Number.isSafeInteger(n) && n > 0)) {
    throw new RangeError("Expected positive counts of days and items");
  }
  const { fsrs, discrimination } = settings;
  // C41 clocks as in partial-recall.ts. Only the hidden learner uses this law.
  const truth =
    model === "power"
      ? new PowerLawMemory()
      : new ScaledFsrsMemory(fsrs, model === "fast" ? 2 : model === "slow" ? 0.5 : 1, start);
  // Like #286, each item has one mark and a known standard-normal difficulty.
  // The first study installs a good memory and one B9 gain. Later reviews change recall only.
  const difficulty = seeded(mixSeed(seed, 0));
  const ability = Array.from({ length: items }, () =>
    chanceCorrect(STARTING_ABILITY_MEAN + settings.delta, {
      discrimination,
      difficulty: normal(difficulty),
      guessing: 0,
    }),
  );
  const states = new Map<
    number,
    { belief: FsrsState; hidden: MemoryState; last: number; reviews: number }
  >();
  const picks: number[] = [];
  const marks: number[] = [];
  const firstStudy: (number | null)[] = Array(items).fill(null);
  const gaps: number[] = [];
  // FSRS computes a due field. Projection v0 never consults it (B7, C37).
  const retention = DEFAULT_OPTIONS.plannedRetention;

  for (let day = 0; day < days; day++) {
    const now = at(day);
    const { first, last } = forecastWindow(policy, day);
    // Uniform daily quadrature for ADR-0046. Project without further practice.
    function average(state: FsrsState, reviewed: number) {
      let sum = 0;
      for (let d = first; d <= last; d++) sum += fsrs.recall(state.stability, d - reviewed);
      return sum / (last - first + 1);
    }
    const fresh = fsrs.review(undefined, "good", now, retention);
    const firstGain = average(fresh, day);
    let best = -Infinity;
    let pick = 0;
    for (let i = 0; i < items; i++) {
      const prior = states.get(i);
      let gain = firstGain;
      if (prior) {
        // ADR-0051: weight review branches by recall now, not exam ability.
        const p = fsrs.recallAt(prior.belief, now);
        const good = fsrs.review(prior.belief, "good", now, retention);
        const again = fsrs.review(prior.belief, "again", now, retention);
        gain =
          p * average(good, day) +
          (1 - p) * average(again, day) -
          average(prior.belief, prior.last);
      }
      const score = ability[i]! * gain;
      if (score > best) {
        best = score;
        pick = i;
      }
    }

    picks.push(pick);
    const prior = states.get(pick);
    if (!prior) {
      firstStudy[pick] = day;
      states.set(pick, { belief: fresh, hidden: truth.start(now), last: day, reviews: 0 });
    } else {
      gaps.push(day - prior.last);
      // Pair draws by item and review ordinal even when policies move the practice day.
      const u = seeded(mixSeed(seed, 1, pick, prior.reviews))();
      const grade = u < truth.recall(prior.hidden, now) ? "good" : "again";
      states.set(pick, {
        belief: fsrs.review(prior.belief, grade, now, retention),
        hidden: truth.review(prior.hidden, grade, now),
        last: day,
        reviews: prior.reviews + 1,
      });
    }

    const probe = at(day + 1);
    let expected = 0;
    for (const [i, state] of states) expected += ability[i]! * truth.recall(state.hidden, probe);
    marks.push(expected);
  }
  return { picks, marks, firstStudy, gaps, minutes: days * settings.questionMinutes.worded };
}

/** Score the same daily probes with uniform or linearly tilted date probabilities. */
export function evaluateWindow(run: { marks: readonly number[] }, first: number, last: number) {
  checkDates({ first, last });
  if (last > run.marks.length) throw new RangeError("Assessment beyond the recorded days");
  const count = last - first + 1;
  const weight = (count * (count + 1)) / 2;
  let uniform = 0,
    early = 0,
    late = 0;
  for (let d = first; d <= last; d++) {
    const value = run.marks[d - 1]!;
    uniform += value;
    early += (last - d + 1) * value;
    late += (d - first + 1) * value;
  }
  return { uniform: uniform / count, early: early / weight, late: late / weight };
}

// #460 calendar fixture. From 9 January 2023 compare the whole calendar month
// and the stated narrower interval. The precise scheduled day is a probe only.
// Use run 002's cell size unless replaying a subset of learners. A subset of
// forgetting models gives exactly those models' rows of the full comparison.
export function compareExamWindows(
  settings: SelectorSettings,
  seeds: readonly number[] = Array.from({ length: 16 }, (_, i) => mixSeed(460, i)),
  models: readonly Model[] = MODELS,
) {
  if (!seeds.length) throw new RangeError("Expected at least one simulated learner");
  if (!models.length || models.some((m) => !MODELS.includes(m))) {
    throw new RangeError(`Expected forgetting models from ${MODELS.join(", ")}`);
  }
  const april = (day: number) => (Date.UTC(2023, 3, day) - start) / dayMs;
  const periods = {
    month: { first: april(1), last: april(30) },
    range: { first: april(17), last: april(28) },
  };
  const rows = [];
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  // One item per opportunity in the shortest C44 horizon.
  for (const model of models) {
    const run = (policy: ExamWindow, days: number) =>
      seeds.map((seed) => studyWindow(settings, policy, { seed, days, items: horizons[0], model }));
    // Replay the same rolling histories for both calendar comparisons.
    const rolling = horizons.map((policy) => ({
      policy: String(policy),
      runs: run(policy, periods.month.last),
    }));
    for (const [period, dates] of Object.entries(periods)) {
      const calendar = { policy: "calendar", runs: run(dates, dates.last) };
      for (const { policy, runs } of [...rolling, calendar]) {
        const results = runs.map((r) => evaluateWindow(r, dates.first, dates.last));
        const scheduled = april(28);
        // Count only actions before the scheduled probe. Means pool observed
        // first starts and completed intervals; expose both denominators.
        const first = runs.map((r) =>
          r.firstStudy.filter((d): d is number => d !== null && d < scheduled),
        );
        const starts = first.flat();
        const gaps = runs.flatMap((r, i) => r.gaps.slice(0, scheduled - first[i]!.length));
        rows.push({
          period,
          policy,
          model,
          uniform: mean(results.map((r) => r.uniform)),
          early: mean(results.map((r) => r.early)),
          late: mean(results.map((r) => r.late)),
          scheduled: mean(runs.map((r) => r.marks[scheduled - 1]!)),
          started: starts.length / runs.length,
          firstStudyDay: mean(starts),
          reviews: gaps.length / runs.length,
          meanGap: mean(gaps),
          minutes: scheduled * settings.questionMinutes.worded,
        });
      }
    }
  }
  return rows;
}
