// Offline C43 counterexamples, not a tuning run. See docs/research/205-memory-onset.md.
import { it, expect } from "vitest";
import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  loadTunables,
  pickNext,
  settingsFromTunables,
  type FsrsState,
  type ItemBelief,
} from "@synapse/core";
import { PowerLawMemory } from "../src/students.js";

// Use the fading/fresh fixture in core/test/score.test.ts and the three-day
// spacing in core/test/fsrs.test.ts. Exhaust both grades and an absent repeat.
const day = (offset: number) => new Date(Date.UTC(2026, 11, 1 + offset, 9));
const now = day(0);
const examDate = day(21);
const first = day(-10);
const repeat = day(-10 + 3);
const ability = { mean: 2, uncertainty: 0.5 };
const grades = ["again", "good"] as const;
const histories = grades.flatMap((initial) =>
  [undefined, ...grades].map((second) => ({ initial, second })),
);
type History = (typeof histories)[number];
type Rule = "attempt" | "recall";
const retention = DEFAULT_OPTIONS.plannedRetention;

it("compares C43 on identical held-out probes and exam-oriented picks", async () => {
  const settings = settingsFromTunables(await loadTunables());
  const { fsrs, discrimination } = settings;
  const able = chanceCorrect(ability.mean, { difficulty: 0, discrimination, guessing: 0 });
  const fresh = fsrs.review(undefined, "good", now, retention);

  function replay({ initial, second }: History, rule: Rule) {
    let state: FsrsState | undefined;
    if (rule === "attempt" || initial === "good") {
      state = fsrs.review(undefined, initial, first, retention);
    }
    if (second && (state || second === "good")) {
      state = fsrs.review(state, second, repeat, retention);
    }
    return state;
  }

  // One latent world requires correct recall. Another leaves a memory
  // after feedback even on failure. A third uses the simulator's power law.
  const power = new PowerLawMemory();
  function traces({ initial, second }: History) {
    const start = power.start(first);
    return second ? power.review(start, second, repeat) : start;
  }
  const predict = (state?: FsrsState) => (state ? able * fsrs.recallAt(state, examDate) : 0);
  const worlds = {
    recall: (h: History) => predict(replay(h, "recall")),
    feedback: (h: History) => predict(replay(h, "attempt")),
    power: (h: History) => able * power.recall(traces(h), examDate),
  };

  function choice(memory: FsrsState | undefined, projection: "v0" | "v1") {
    const ids = ["target", "alternative"];
    const beliefs = new Map<string, ItemBelief>([
      ["target", { ability, taught: true, memory }],
      ["alternative", { ability, taught: true, memory: fresh }],
    ]);
    return pickNext({
      settings,
      now,
      examDate,
      beliefs,
      items: new Map(
        ids.map((id) => [id, { id, difficulty: 0, marks: 1, prerequisites: [], dependents: [] }]),
      ),
      focus: { accuracy: 1, gain: 1 },
      speedFactor: 1,
      options: { ...DEFAULT_OPTIONS, projection, sampling: "mean" },
      random: () => {
        throw new Error("Expected deterministic picks");
      },
    })!.itemId;
  }

  // Fit once to an earlier, disjoint set of items with the same relative
  // times. Integrate over every possible set of independent binary labels.
  const rows = histories.map((h) => {
    const attempt = replay(h, "attempt");
    const recall = replay(h, "recall");
    if (h.initial === "good") expect(attempt).toEqual(recall);
    if (h.initial === "again" && !h.second) expect(recall).toBeUndefined();
    return {
      h,
      attempt: predict(attempt),
      recall: predict(recall),
      v0: choice(attempt, "v0") !== choice(recall, "v0"),
      v1: choice(attempt, "v1") !== choice(recall, "v1"),
    };
  });
  const changes = rows.filter((r) => r.v1).length;
  expect(rows.some((r) => r.v0)).toBe(false);
  expect(rows.filter((r) => r.v1).map((r) => r.h)).toEqual([
    { initial: "again", second: undefined },
    { initial: "again", second: "again" },
  ]);
  for (const [name, truth] of Object.entries(worlds)) {
    let fit = [{ delta: 0, mass: 1 }];
    let attemptLoss = 0;
    let recallLoss = 0;
    for (const row of rows) {
      const q = truth(row.h);
      const loss = (p: number, y: number) => (p - y) ** 2;
      fit = fit.flatMap(({ delta, mass }) =>
        [0, 1].map((y) => ({
          delta: delta + loss(row.attempt, y) - loss(row.recall, y),
          mass: mass * (y ? q : 1 - q),
        })),
      );
      // Later items have independent outcomes given this fixed latent world.
      const risk = (p: number) => q * loss(p, 1) + (1 - q) * loss(p, 0);
      attemptLoss += risk(row.attempt);
      recallLoss += risk(row.recall);
    }
    expect(fit.reduce((sum, row) => sum + row.mass, 0)).toBeCloseTo(1);
    const early = fit.reduce((sum, row) => (row.delta < 0 ? sum + row.mass : sum), 0);
    const average = (a: number, b: number) => (early * a + (1 - early) * b) / rows.length;
    console.log(name, {
      firstAttempt: attemptLoss / rows.length,
      firstRecall: recallLoss / rows.length,
      personalized: average(attemptLoss, recallLoss),
      probabilityOfAttemptRule: early,
      v0Changes: rows.filter((r) => r.v0).length,
      v1Changes: changes,
      personalizedV1ChangedShare: average(changes, 0),
    });
    if (name === "recall") expect(recallLoss).toBeLessThan(attemptLoss);
    if (name === "feedback") expect(attemptLoss).toBeLessThan(recallLoss);
  }
});
