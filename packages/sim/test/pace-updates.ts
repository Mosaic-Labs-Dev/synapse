// #308, test only. See docs/research/308-pace-updates.md for the design and sources.
import {
  DEFAULT_OPTIONS,
  loadTunables,
  pickNext,
  PRACTICE_FORMATS,
  settingsFromTunables,
  type CourseItem,
  type SelectorSettings,
} from "@vanilla/core";
import { mixSeed, normal, seeded } from "../src/random.js";
import { EVIDENCE } from "../src/students.js";

// Historical simulator assumptions (B10), not calibrated learner settings.
const prior = 0.25;
const noise = 0.09;
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const variance = (xs: number[]) => {
  const m = mean(xs);
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
};

export function estimates(logRatios: number[]) {
  const n = logRatios.length;
  const sum = logRatios.reduce((s, x) => s + x, 0);
  // Closed form of simulate.ts learnFromAnswer, with the same prior in both fits.
  const fit = (r: number) => {
    const v = 1 / (1 / prior + n / r);
    return { logFactor: (v * sum) / r, predictionSd: Math.sqrt(v + r) };
  };
  const fixed = { logFactor: 0, predictionSd: null };
  const sample = n > 1 ? variance(logRatios) : 0;
  return { current: fit(noise), fixed, local: sample > 0 ? fit(sample) : fixed };
}

// Freeze a choice between taught and untaught material. Equal marks and
// neutral difficulty. Beliefs from the worked comparison in ADR-0065.
function choice(settings: SelectorSettings, day: number, seed: number) {
  const items = new Map<string, CourseItem>();
  for (const id of ["practice", "lesson"]) {
    items.set(id, { id, marks: 1, difficulty: 0, prerequisites: [], dependents: [] });
  }
  const beliefs = new Map([
    ["practice", { taught: true, ability: { mean: 0.3, uncertainty: 0.5 } }],
    ["lesson", { taught: false, ability: { mean: -1, uncertainty: 1.5 } }],
  ]);
  return (speedFactor: number, teachingAndSwitchCosts: boolean) => {
    const pick = pickNext({
      items,
      beliefs,
      settings,
      speedFactor,
      focus: { gain: 1, accuracy: 1 },
      now: new Date(day * 86400000),
      examDate: new Date(days * 86400000),
      random: seeded(seed), // replay the same Thompson draws across estimators
      options: { ...DEFAULT_OPTIONS, teachingAndSwitchCosts },
    })!;
    return [pick.itemId, pick.questionFormat, pick.lessonFormat].join("/");
  };
}

export interface Observation {
  baseline: number;
  minutes: number | null;
}

export function replay(settings: SelectorSettings, learner: number, history: Observation[]) {
  const past: number[] = [];
  return history.map(({ baseline, minutes }, day) => {
    const forecasts = estimates(past);
    const pick = choice(settings, day, mixSeed(1, learner, day));
    const scored = (method: keyof typeof forecasts) => {
      const { logFactor, predictionSd } = forecasts[method];
      const factor = Math.exp(logFactor);
      return {
        forecast: baseline * factor,
        predictionSd,
        full: pick(factor, true),
        answerOnly: pick(factor, false),
      };
    };
    const predictions = {
      current: scored("current"),
      fixed: scored("fixed"),
      local: scored("local"),
    };
    if (minutes !== null && minutes > 0) past.push(Math.log(minutes / baseline));
    return { minutes, predictions };
  });
}

// Design size and horizon from run 002. One timing per session.
// Seed 1 as in the simulator CLI. Matched log speed SD from students.ts (C41).
const learners = 16;
const days = 21;
const scenarios = [
  "ordinary",
  "wide",
  "sameMean",
  "fluent",
  "persistent",
  "interrupted",
  "missing",
] as const;

export async function study() {
  const tunables = await loadTunables();
  const settings = settingsFromTunables(tunables);
  const breakMinutes = tunables.get<number[]>("C52")[1]!;
  return scenarios.map((scenario) => {
    const wide = scenario === "wide" || scenario === "sameMean";
    const sd = wide ? EVIDENCE.timeNoise : Math.sqrt(noise);
    const shift = scenario === "sameMean" ? (noise - sd ** 2) / 2 : 0;
    const histories = Array.from({ length: learners }, (_, learner) => {
      const random = seeded(mixSeed(1, learner));
      const pace = normal(random, 0, 0.25);
      const history = Array.from({ length: days }, (_, day) => {
        const format = PRACTICE_FORMATS[day % PRACTICE_FORMATS.length]!;
        const baseline =
          settings.questionMinutes[format] * Math.exp(settings.difficultySlope * normal(random));
        const active = baseline * Math.exp(pace + shift + normal(random, 0, sd));
        if (scenario === "persistent" || (day === 0 && scenario === "fluent")) {
          return { baseline, minutes: active * Math.exp(-EVIDENCE.timeNoise) };
        }
        if (day === 0) {
          if (scenario === "missing") return { baseline, minutes: null };
          if (scenario === "interrupted") return { baseline, minutes: active + breakMinutes };
        }
        return { baseline, minutes: active };
      });
      return replay(settings, learner, history);
    });
    return { scenario, histories };
  });
}

if (import.meta.main) {
  for (const { scenario, histories } of await study()) {
    for (const [phase, from, to] of [
      ["first", 0, 1],
      ["second", 1, 2],
      ["later", 2, days],
    ] as const) {
      // The manipulated first observation is an input only, never a test target.
      if (phase === "first" && !["ordinary", "wide", "sameMean"].includes(scenario)) continue;
      for (const method of ["current", "fixed", "local"] as const) {
        const sessions = histories.map((h) =>
          h.slice(from, to).map(({ minutes, predictions }) => {
            if (minutes === null || minutes <= 0) throw new Error("Missing forecast target");
            const current = predictions.current;
            const p = predictions[method];
            const error = Math.abs(Math.log(p.forecast / minutes));
            return {
              error,
              minutes,
              difference: error - Math.abs(Math.log(current.forecast / minutes)),
              bias: p.forecast - minutes,
              change: p.full !== current.full,
              controlChange: p.answerOnly !== current.answerOnly,
              inside: p.predictionSd === null ? null : error <= p.predictionSd,
            };
          }),
        );
        const all = sessions.flat();
        const paired = sessions.map((h) => mean(h.map((r) => r.difference)));
        console.log(
          JSON.stringify({
            scenario,
            phase,
            method,
            n: all.length,
            meanMinutes: mean(all.map((r) => r.minutes)),
            logMae: mean(all.map((r) => r.error)),
            minuteMae: mean(all.map((r) => Math.abs(r.bias))),
            bias: mean(all.map((r) => r.bias)),
            delta: mean(paired),
            se: Math.sqrt(variance(paired) / learners),
            changes: all.filter((r) => r.change).length,
            answerOnlyChanges: all.filter((r) => r.controlChange).length,
            inside: all.filter((r) => r.inside).length,
            bands: all.filter((r) => r.inside !== null).length,
          }),
        );
      }
    }
  }
}
