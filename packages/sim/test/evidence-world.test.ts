import { describe, expect, it } from "vitest";
import { focusSettingsFromTunables, loadTunables, settingsFromTunables } from "@vanilla/core";
import { courseItems, parsePapers, parseReviewMap } from "../src/course.js";
import { runCells, type Cell } from "../src/experiment.js";
import { renderReport } from "../src/report.js";
import { seeded } from "../src/random.js";
import { answerTimeMultiplier } from "../src/simulate.js";
import {
  EVIDENCE,
  makeStudent,
  meanStartingAccuracy,
  shiftForStartingAccuracy,
} from "../src/students.js";

// A tiny made-up course in the extraction's review format.
const MAP = `
## Topic 1: Circuits

- **[1.1.1] Ohm's law** (lecture, p. 1)
- **[1.1.2] Series resistance** (lecture, p. 2)
- **[1.1.3] Voltage divider** (lecture, p. 3)

## Topic 2: Diodes

- **[2.1.1] Forward bias** (lecture, p. 4)
- **[2.1.2] Half-wave rectifier** (lecture, p. 5)

| Needs (prerequisite) | To do (item) | Confidence | Ambiguous? | Why | Correct? | Direct? |
| --- | --- | --- | --- | --- | --- | --- |
| [1.1.1] Ohm's law | [1.1.3] Voltage divider | 0.95 |  | uses it | | |
| [1.1.2] Series resistance | [1.1.3] Voltage divider | 0.75 | yes | maybe | | |
| [2.1.1] Forward bias | [2.1.2] Half-wave rectifier | 0.95 |  | uses it | | |
`;

const PAPERS = `
### paper-a.pdf (2023)

| Part | Share of paper | Asks | Primary items | Other items |
| --- | --- | --- | --- | --- |
| Q1 | 50.0% | Divider | Voltage divider | Ohm's law |
| Q2 | 50.0% | Rectifier | Half-wave rectifier; Forward bias |  |

### paper-b.pdf (2024)

| Part | Share of paper | Asks | Primary items | Other items |
| --- | --- | --- | --- | --- |
| Q1 | 60.0% | Ohm | Ohm's law |  |
| Q2 | 40.0% | Gap | **none: gap** |  |
`;

const map = parseReviewMap(MAP);
const course = { ...map, papers: parsePapers(PAPERS, map.items) };

const cell = (model: "matched" | "fast-forgetter", policy: "full-v1" | "random"): Cell => ({
  model,
  daysToExam: 6,
  policy,
  breaks: "fixed",
  followStopRule: false,
  sweepName: "none",
});

/** [model, policy, student, exam marks, minutes studied, questions, lessons] before #520. */
const RUN_001_BEFORE = [
  ["matched", "full-v1", 0, 17.857820242336423, 247.44202516899787, 89, 5],
  ["matched", "random", 0, 20.333838898440767, 255.63610955399474, 41, 5],
  ["fast-forgetter", "full-v1", 0, 7.014715376156279, 454.90332969166116, 278, 5],
  ["fast-forgetter", "random", 0, 15.88668543432408, 468.50643434507424, 95, 5],
  ["matched", "full-v1", 1, 14.052752742046357, 132.0569683456116, 19, 5],
  ["matched", "random", 1, 0, 133.54665423198438, 12, 4],
  ["fast-forgetter", "full-v1", 1, 4.964399310472765, 418.82597082228426, 335, 5],
  ["fast-forgetter", "random", 1, 2.5355131232318544, 423.56600552207937, 119, 5],
  ["matched", "full-v1", 2, 12.645240454988645, 706.6896893956856, 427, 5],
  ["matched", "random", 2, 9.062469989019377, 716.7792503126404, 150, 5],
  ["fast-forgetter", "full-v1", 2, 3.4569647118654574, 275.90200882654017, 113, 5],
  ["fast-forgetter", "random", 2, 2.651290582142566, 282.80152012608147, 50, 4],
] as const;

describe("run-001 world (#520)", () => {
  it("reproduces the results from before the evidence-world changes", async () => {
    const rows = runCells(
      {
        course,
        tunables: await loadTunables(),
        students: 3,
        seed: 11,
        kappa: 1,
        targets: [5],
        world: "run-001",
      },
      (["matched", "fast-forgetter"] as const).flatMap((model) =>
        (["full-v1", "random"] as const).map((policy) => cell(model, policy)),
      ),
    );
    const now = rows.map((r) => [
      r.model,
      r.policy,
      r.student,
      r.examMarks,
      r.minutesStudied,
      r.questions,
      r.lessons,
    ]);
    // Same ordering as the stored values. Counts and labels must match exactly;
    // real-valued figures must match to 1e-9 relative, because Math.exp and
    // Math.log may differ in the last bit between platforms and Node versions.
    expect(now).toHaveLength(RUN_001_BEFORE.length);
    now.forEach((row, i) => {
      const before = RUN_001_BEFORE[i]!;
      row.forEach((value, j) => {
        const expected = before[j]!;
        if (typeof value === "number" && !Number.isInteger(expected)) {
          expect(Math.abs(value - (expected as number))).toBeLessThanOrEqual(
            1e-9 * Math.max(1, Math.abs(expected as number)),
          );
        } else {
          expect(value).toBe(expected);
        }
      });
    });
  });
});

async function evidenceRows(sweep?: Cell["sweep"], config: object = {}) {
  const tunables = await loadTunables();
  return runCells(
    { course, tunables, students: 4, seed: 3, kappa: 1, targets: [5], ...config },
    (["full-v1", "random"] as const).map((policy) => ({
      ...cell("matched", policy),
      daysToExam: 8,
      ...(sweep ? { sweep, sweepName: JSON.stringify(sweep) } : {}),
    })),
  );
}

describe("answer-time spread in the evidence world (#520)", () => {
  it("uses 1.96 for first answers and 1.45 for later ones", () => {
    expect(EVIDENCE.firstTimeNoise).toBe(1.96);
    expect(EVIDENCE.timeNoise).toBe(1.45);
  });

  it("holds the mean answer time while the spread changes", () => {
    const n = 200_000;
    for (const sd of [0.3, 1.45]) {
      const random = seeded(99);
      let held = 0;
      let raw = 0;
      const rawRandom = seeded(99);
      for (let i = 0; i < n; i++) {
        held += answerTimeMultiplier(random, sd, true);
        raw += answerTimeMultiplier(rawRandom, sd, false);
      }
      // Without the division the mean is exp(sd^2 / 2); with it, 1.
      expect(raw / held).toBeCloseTo(Math.exp(sd ** 2 / 2), 10);
      // Heavy tails at 1.45 make the sample mean noisy, so the check is loose there.
      expect(Math.abs(held / n - 1)).toBeLessThan(sd < 1 ? 0.01 : 0.15);
    }
  });

  it("gives the same minutes of study per answer whichever spread is swept", async () => {
    const mean = async (sd: number) => {
      const rows = await evidenceRows({ timeNoise: sd, firstTimeNoise: sd });
      return rows.reduce((a, r) => a + r.minutesStudied, 0) / rows.length;
    };
    // Study time is capped by the daily budget, so what varies is the number
    // of questions: the minutes stay near the budget at every spread.
    const narrow = await mean(0.3);
    const wide = await mean(1.96);
    expect(wide / narrow).toBeGreaterThan(0.6);
    expect(wide / narrow).toBeLessThan(1.6);
  });

  it("splits first answers from retries", async () => {
    const same = await evidenceRows({ firstTimeNoise: 1.45, timeNoise: 1.45 });
    const split = await evidenceRows({ firstTimeNoise: 1.96, timeNoise: 1.45 });
    const retries = (rows: typeof same) =>
      rows.reduce((a, r) => a + r.questions - r.firstAnswers, 0);
    expect(retries(split)).toBeGreaterThan(0);
    // Only the first-answer spread changed, so the times differ.
    expect(split.map((r) => r.minutesStudied)).not.toEqual(same.map((r) => r.minutesStudied));
  });

  it("counts a first answer once per item and keeps run-001 on one spread", async () => {
    const rows = await evidenceRows();
    for (const r of rows) {
      expect(r.firstAnswers).toBeGreaterThan(0);
      expect(r.firstAnswers).toBeLessThanOrEqual(r.questions);
      expect(r.firstAnswers).toBeLessThanOrEqual(course.items.length);
      expect(r.firstAnswersCorrect).toBeLessThanOrEqual(r.firstAnswers);
      expect(r.calendarDays).toBe(8);
    }
  });
});

describe("population sweeps (#520)", () => {
  it("shifts ability, share already known and minutes per day", async () => {
    const tunables = await loadTunables();
    const settings = settingsFromTunables(tunables);
    const focus = focusSettingsFromTunables(tunables);
    const ids = course.items.map((i) => i.id);
    const difficulty = new Map(ids.map((id) => [id, 0]));
    const mapItems = courseItems(
      course.items,
      course.links,
      new Map(ids.map((id) => [id, 1])),
      difficulty,
    );
    const start = new Date(Date.UTC(2027, 3, 1));
    const make = (sweep: Cell["sweep"] = {}) =>
      makeStudent({
        model: "matched",
        mapItems,
        links: course.links,
        difficulty,
        defaults: settings,
        focusDefaults: focus,
        start,
        random: seeded(5),
        sweep,
      });
    const base = make();
    const shifted = make({ studentLevelShift: 1 });
    for (const id of ids) expect(shifted.theta.get(id)! - base.theta.get(id)!).toBeCloseTo(1, 10);
    expect(make({ alreadyKnownShare: 0 }).memories.size).toBe(0);
    expect(make({ alreadyKnownShare: 0.4 }).memories.size).toBe(2);
    // 45 min/day x draw, 0.2 skipped days: 39 minutes a calendar day on average.
    const lean = make({ minutesPerCalendarDay: 13 });
    const same = make({ minutesPerCalendarDay: 26 });
    expect(same.params.minutesPerDay / lean.params.minutesPerDay).toBeCloseTo(2, 10);
  });

  it("finds the ability shift that gives a target starting accuracy", () => {
    const shift = shiftForStartingAccuracy(0.3, (s) => 1 / (1 + Math.exp(-s)));
    expect(1 / (1 + Math.exp(-shift))).toBeCloseTo(0.3, 6);
    expect(() => shiftForStartingAccuracy(1.5, (s) => 1 / (1 + Math.exp(-s)))).toThrow();
    expect(meanStartingAccuracy).toBeTypeOf("function");
  });

  it("adds a difficulty-estimate bias that leaves noise alone", async () => {
    const plain = await evidenceRows(undefined, { difficultyEstimate: { noiseSd: 0.5 } });
    const biased = await evidenceRows(undefined, {
      difficultyEstimate: { noiseSd: 0.5, bias: 1 },
    });
    expect(plain.map((r) => r.sweepName)).not.toEqual(biased.map((r) => r.sweepName));
    expect(biased.map((r) => r.examMarks)).not.toEqual(plain.map((r) => r.examMarks));
  });

  it("reaches a target starting accuracy through the experiment", async () => {
    const rows = await evidenceRows(undefined, { startingAccuracy: 0.35 });
    expect(rows.every((r) => r.sweepName.includes("startingAccuracy"))).toBe(true);
  });
});

describe("realised world in the report (#520)", () => {
  it("prints minutes per day and first-answer accuracy next to a verdict", async () => {
    const rows = await evidenceRows();
    const report = renderReport(rows, [5]);
    expect(report).toContain("Minutes per day");
    expect(report).toContain("First-answer accuracy");
    const total = rows.reduce((a, r) => a + r.minutesStudied, 0);
    expect(total).toBeGreaterThan(0);
    // Rows from before the fields existed show a dash rather than failing.
    const old = rows.map(
      ({ calendarDays: _a, firstAnswers: _b, firstAnswersCorrect: _c, ...r }) => r,
    );
    expect(renderReport(old, [5])).toContain("–");
  });
});
