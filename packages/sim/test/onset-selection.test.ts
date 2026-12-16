// Offline C43 sensitivity panel (#299). No production scheduling or grading changes.
import { expect, it } from "vitest";
import {
  DEFAULT_OPTIONS,
  chanceCorrect,
  loadTunables,
  scoreCandidates,
  settingsFromTunables,
  type CourseItem,
  type FsrsState,
} from "@synapse/core";
import { PowerLawMemory } from "../src/students.js";

// As in memory-onset.test.ts, three-day spacing, fixed IRT and a three-week exam.
const settings = settingsFromTunables(await loadTunables());
const ability = { mean: 2, uncertainty: 0.5 };
const question = { difficulty: 0, discrimination: settings.discrimination, guessing: 0 };
const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 9));
const first = day(-10);
const exam = day(21);
const ids = ["A", "B", "C"];
const grades = ["good", "again"] as const;
type Verdict = (typeof grades)[number] | "lucky";
type Event = { at: Date; verdict: Verdict };
type Rule = "legacy" | "recall" | "attempt";
type World = Rule | "ability" | "power" | "gain";
const worlds: World[] = ["legacy", "recall", "attempt", "ability", "power", "gain"];
const power = new PowerLawMemory();

// Luck occurs only in the initial panel. Every later verdict is clear (B24).
function replay(events: Event[], rule: Rule) {
  let memory: FsrsState | undefined;
  for (const { at, verdict } of events) {
    if (verdict === "lucky" && rule !== "legacy") continue;
    if (!memory && verdict === "again" && rule !== "attempt") continue;
    const grade = verdict === "lucky" ? "good" : verdict;
    memory = settings.fsrs.review(memory, grade, at, DEFAULT_OPTIONS.plannedRetention);
  }
  return memory;
}

// Each world changes one assumption relative to the specified FSRS control.
// The scorer never sees the hidden rule or the held-out papers.
function examChance(events: Event[], world: World) {
  const able = chanceCorrect(ability.mean, question);
  if (world === "power") {
    const graded = events.filter((e) => e.verdict !== "lucky");
    const [initial, ...rest] = graded;
    if (!initial) return 0;
    let trace = power.start(initial.at);
    for (const event of rest) {
      trace = power.review(trace, event.verdict === "good" ? "good" : "again", event.at);
    }
    return able * power.recall(trace, exam);
  }
  const onset = world === "ability" || world === "gain" ? "recall" : world;
  const memory = replay(events, onset);
  if (!memory) return world === "ability" ? able : 0;
  let theta = ability.mean;
  if (world === "gain" && events[0]!.verdict !== "good") {
    // Isolate card gain at IRT success alone, even when the exam has a prerequisite.
    for (const event of events.slice(1)) {
      const p = chanceCorrect(theta, question);
      theta +=
        settings.delta *
        settings.questionGainMultiplier.card *
        (p + (1 - p) * settings.wrongAnswerShare);
      if (event.verdict === "good") break;
    }
  }
  return chanceCorrect(theta, question) * settings.fsrs.recallAt(memory, exam);
}

function course(link: boolean) {
  return new Map<string, CourseItem>(
    ids.map((id) => [
      id,
      {
        id,
        marks: 1,
        difficulty: question.difficulty,
        prerequisites: link && id === "B" ? [{ itemId: "A" }] : [],
        dependents: link && id === "A" ? ["B"] : [],
      },
    ]),
  );
}

// Rotate the three initial histories over every position. Exhaust the binary
// verdicts at the three subsequent study slots, irrespective of policy.
const initial: Verdict[] = ["good", "again", "lucky"];
const cases = initial.flatMap((a) =>
  initial
    .filter((b) => a !== b)
    .flatMap((b) => {
      const c = initial.find((v) => v !== a && v !== b)!;
      return grades.flatMap((x) =>
        grades.flatMap((y) =>
          grades.map((z) => ({
            start: [a, b, c],
            tape: [x, y, z],
          })),
        ),
      );
    }),
);
type Case = (typeof cases)[number];

function study(
  { start, tape }: Case,
  rule: Rule,
  items: Map<string, CourseItem>,
  projection: "v0" | "v1",
) {
  const histories = new Map<string, Event[]>(
    ids.map((id, i) => [id, [{ at: first, verdict: start[i]! }]]),
  );
  const picks: string[] = [];
  let minutes = 0;
  for (const [index, verdict] of tape.entries()) {
    const now = day(index * 3);
    const beliefs = new Map(
      ids.map((id) => [id, { ability, taught: true, memory: replay(histories.get(id)!, rule) }]),
    );
    const pick = scoreCandidates({
      now,
      examDate: exam,
      items,
      beliefs,
      settings,
      focus: { gain: 1, accuracy: 1 },
      speedFactor: 1,
      options: { ...DEFAULT_OPTIONS, projection, sampling: "mean", teachingAndSwitchCosts: false },
      random: () => {
        throw new Error("Expected mean scoring");
      },
    }).find((candidate) => candidate.questionFormat === "card")!;
    picks.push(pick.itemId);
    minutes += pick.minutes;
    histories.get(pick.itemId)!.push({ at: now, verdict });
  }

  // One withheld one-mark paper per item. Average a complete rotation before pairing.
  function papers(world: World) {
    const own = (id: string) => examChance(histories.get(id)!, world);
    return ids.map((id) =>
      items.get(id)!.prerequisites.reduce((p, pre) => p * own(pre.itemId), own(id)),
    );
  }
  const forecast = papers(rule);
  const coverage = new Set(picks).size;
  return { picks, minutes, coverage, repeats: picks.length - coverage, papers, forecast };
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const risk = (p: number, q: number) => q * (1 - p) ** 2 + (1 - q) * p ** 2;
const brier = (forecast: number[], truth: number[]) =>
  mean(truth.map((q, i) => risk(forecast[i]!, q)));

it("keeps guesses separate from clear retrieval and permits learning without a correct score", () => {
  const luck: Event[] = [{ at: first, verdict: "lucky" }];
  const failure: Event[] = [{ at: first, verdict: "again" }];
  expect(examChance(luck, "legacy")).toBeGreaterThan(0);
  expect(examChance(luck, "recall")).toBe(0);
  expect(examChance(luck, "attempt")).toBe(0);
  expect(examChance(luck, "ability")).toBeGreaterThan(0);
  expect(examChance(failure, "attempt")).toBeGreaterThan(0);
  expect(examChance(failure, "legacy")).toBe(0);
  const clear: Event[] = [
    { at: day(0), verdict: "good" },
    { at: day(3), verdict: "again" },
  ];
  expect(replay(clear, "attempt")).toEqual(replay(clear, "recall"));
  expect(replay([...luck, ...clear], "attempt")).toEqual(replay(clear, "recall"));
  expect(replay([...failure, ...clear], "recall")).toEqual(replay(clear, "recall"));
  expect(replay(clear, "recall")!.lastReview).toBe(day(3).toISOString());
  expect(examChance(clear, "recall")).toBe(examChance(clear, "gain"));
  expect(examChance([...failure, ...clear], "gain")).toBeGreaterThan(examChance(clear, "recall"));
});

it("pairs all policies on identical tapes, clocks and held-out papers", () => {
  expect(cases).toHaveLength(48);
  for (const [projection, link] of [
    ["v1", false],
    ["v0", false],
    ["v1", true],
  ] as const) {
    const items = course(link);
    const runs = cases.map((row) => ({
      legacy: study(row, "legacy", items, projection),
      recall: study(row, "recall", items, projection),
      attempt: study(row, "attempt", items, projection),
    }));
    for (const policy of ["legacy", "recall", "attempt"] as const) {
      const selected = runs.map((r) => r[policy]);
      // Reforecast the reference histories too. A policy can otherwise improve
      // its Brier score by steering practice toward easy-to-predict outcomes.
      const commonForecast = runs.map(({ recall }) => recall.papers(policy));
      const moved = runs.map(
        ({ recall }, i) => recall.picks.filter((id, j) => selected[i]!.picks[j] !== id).length,
      );
      const minutes = settings.questionMinutes.card * cases[0]!.tape.length;
      expect(selected.every((r) => r.minutes === minutes)).toBe(true);
      const coverage = mean(selected.map((r) => r.coverage));
      const repeats = mean(selected.map((r) => r.repeats));
      expect(coverage + repeats).toBeCloseTo(cases[0]!.tape.length);
      const results = worlds.map((world) => {
        const truth = selected.map((row) => row.papers(world));
        const marks = truth.map(mean);
        const reference = runs.map(({ recall }) => recall.papers(world));
        const losses = truth.map((q, i) => brier(selected[i]!.forecast, q));
        const matched = reference.map((q, i) => brier(commonForecast[i]!, q));
        const paired = reference.map((q, i) => marks[i]! - mean(q));
        expect(marks.every((p) => p >= 0 && p <= 1)).toBe(true);
        if (policy === "recall") {
          expect(paired.every((d) => d === 0)).toBe(true);
          expect(matched).toEqual(losses);
        }
        return {
          world,
          marks: mean(marks),
          brier: mean(losses),
          matchedBrier: mean(matched),
          delta: mean(paired),
          min: Math.min(...paired),
          max: Math.max(...paired),
        };
      });
      if (policy === "attempt" && projection === "v1" && !link) {
        expect(mean(moved)).toBeGreaterThan(0);
        expect(results.find((r) => r.world === "recall")!.delta).toBeLessThan(0);
        expect(results.find((r) => r.world === "attempt")!.delta).toBeGreaterThan(0);
      }
      console.log(
        JSON.stringify({
          projection,
          link,
          policy,
          minutes,
          coverage,
          repeats,
          moved: mean(moved),
          results,
        }),
      );
    }
  }
});
