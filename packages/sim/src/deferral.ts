// One-step research comparison for #340. See docs/research/340-deferral-bias.md.
// Each case starts from scratch. The policy never changes the hidden student.
import {
  DEFAULT_OPTIONS,
  PRACTICE_FORMATS,
  hopsFrom,
  scoreCandidates,
  type CourseItem,
  type FsrsState,
  type SelectorOptions,
  type SelectorSettings,
} from "@vanilla/core";
import { mixSeed, seeded } from "./random.js";
import type { TrueMemory } from "./students.js";

// The #166 worked example and core/test/score.test.ts fixtures.
const day = 24 * 60 * 60 * 1000;
const start = new Date("2026-01-01T09:00Z");
const attempt = new Date(start.getTime() + 3 * day);
const minute = 60 * 1000;
const retention = DEFAULT_OPTIONS.plannedRetention;

type Action = "good" | "again" | "skip";
const common = [
  "unaided recall",
  "unaided failure",
  "failure despite help",
  "failure then assisted success",
  "assisted success only",
  "flagged right guess",
  "flagged wrong guess",
  "unknown verdict",
] as const;
const choices = ["right option alone", "wrong option alone"] as const;
export const cases = PRACTICE_FORMATS.flatMap((format) => {
  const events = format === "multiple-choice" ? [...common, ...choices] : common;
  return events.map((event) => ({ format, event }));
});
type Event = (typeof cases)[number]["event"];

// B24 is a proposal. A separately demonstrated failure counts once.
export function actions(event: Event): { defer: Action; again: Action } {
  switch (event) {
    case "unaided recall":
      return { defer: "good", again: "good" };
    case "unaided failure":
    case "failure despite help":
    case "failure then assisted success":
      return { defer: "again", again: "again" };
    case "flagged wrong guess":
      return { defer: "skip", again: "again" };
    default:
      return { defer: "skip", again: "skip" };
  }
}

// For any probability w of counting the additional lapse, E[T] = defer + w * slope.
// Mix outcomes of intact branches, including losses and actual picks.
export function comparison<T>(rows: { defer: T; again: T }[], measure: (value: T) => number) {
  const defer = rows.reduce((sum, row) => sum + measure(row.defer), 0) / rows.length;
  const again = rows.reduce((sum, row) => sum + measure(row.again), 0) / rows.length;
  return { defer, again, slope: again - defer };
}

export function memories({ fsrs }: SelectorSettings) {
  const prior = fsrs.review(undefined, "good", start, retention);
  return {
    skip: prior,
    good: fsrs.review(prior, "good", attempt, retention),
    again: fsrs.review(prior, "again", attempt, retention),
  };
}

// Unknown practice effects span a missed lapse, no trace, or successful
// reinforcement. Clear cases always follow the corresponding true transition.
export function probes(
  settings: SelectorSettings,
  truth: TrueMemory,
  ambiguous: Action,
  delayDays: number,
) {
  const at = new Date(attempt.getTime() + delayDays * day);
  const prior = truth.start(start);
  const states = memories(settings);
  return cases.map(({ event, format }) => {
    const hidden =
      event === "unaided recall"
        ? "good"
        : event === "unaided failure" ||
            event === "failure despite help" ||
            event === "failure then assisted success"
          ? "again"
          : ambiguous;
    const actual = hidden === "skip" ? prior : truth.review(prior, hidden, attempt);
    const q = truth.recall(actual, at);
    const forecast = (action: Action) => {
      const p = settings.fsrs.recallAt(states[action], at);
      return { p, bias: p - q, brier: q * (1 - p) ** 2 + (1 - q) * p ** 2 };
    };
    const { defer, again } = actions(event);
    return { format, event, q, defer: forecast(defer), again: forecast(again) };
  });
}

// Match random draws across all three possible states of the same item.
// Use run 002’s cell size (16 draws here) and exam horizons (3, 21, 90 days).
// The rival is fresh, as old as the target, or fading (#166).
export function nextPicks(settings: SelectorSettings, projection: SelectorOptions["projection"]) {
  const states = memories(settings);
  const items = new Map<string, CourseItem>();
  for (const id of ["target", "rival"]) {
    items.set(id, { id, marks: 1, difficulty: 0, prerequisites: [], dependents: [] });
  }
  const ability = { mean: 2, uncertainty: 0.5 };
  const belief = (memory: FsrsState) => ({ memory, taught: true, ability });
  const hopsFromPrevious = hopsFrom("target", items, settings.hopCap);
  const rows = [];
  for (const days of [3, 21, 90]) {
    for (const age of [0, 3, 10]) {
      const rival = settings.fsrs.review(
        undefined,
        "good",
        new Date(attempt.getTime() - age * day),
        retention,
      );
      for (let draw = 0; draw < 16; draw++) {
        const seed = mixSeed(days, age, draw);
        const pick = (memory: FsrsState) => {
          // pickNext is the first scoreCandidates entry. Keep both scores.
          const ranked = scoreCandidates({
            now: new Date(attempt.getTime() + minute),
            examDate: new Date(attempt.getTime() + days * day),
            settings,
            items,
            hopsFromPrevious,
            beliefs: new Map([
              ["target", belief(memory)],
              ["rival", belief(rival)],
            ]),
            speedFactor: 1,
            focus: { gain: 1, accuracy: 1 },
            options: { ...DEFAULT_OPTIONS, projection },
            random: seeded(seed),
          });
          return {
            repeat: Number(ranked[0]!.itemId === "target"),
            minutes: ranked[0]!.minutes,
            target: ranked.find((c) => c.itemId === "target")!.score,
            rival: ranked.find((c) => c.itemId === "rival")!.score,
          };
        };
        rows.push({
          days,
          age,
          draw,
          skip: pick(states.skip),
          again: pick(states.again),
          good: pick(states.good),
        });
      }
    }
  }
  return rows;
}
