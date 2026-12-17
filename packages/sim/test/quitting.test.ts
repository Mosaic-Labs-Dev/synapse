import { describe, expect, it } from "vitest";
import { loadTunables } from "@synapse/core";
import { parsePapers, parseReviewMap } from "../src/course.js";
import { runCells, type Cell, type Row } from "../src/experiment.js";
import { POLICIES } from "../src/policies.js";
import { quitChance, quitGrid, validateQuitModel, type QuitModel } from "../src/quitting.js";
import { quitEffects, renderReport } from "../src/report.js";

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
| Q2 | 40.0% | Series | Series resistance |  |
`;

const course = (() => {
  const map = parseReviewMap(MAP);
  return { ...map, papers: parsePapers(PAPERS, map.items) };
})();

// Test inputs only, chosen to exercise the code; they are not estimates of C89.
const quit = (perAnswer: number, afterWrong = 0, difficulty = 0): QuitModel => ({
  perAnswer,
  afterWrong,
  difficulty,
});

async function run(model: QuitModel | undefined, settings: Partial<Cell> = {}) {
  const tunables = await loadTunables();
  const cells: Cell[] = (["full-v1", "random"] as const).map((policy) => ({
    model: "matched",
    daysToExam: 5,
    policy,
    breaks: "fixed",
    followStopRule: false,
    endOnWin: true,
    sweepName: "none",
    ...settings,
    ...(model ? { quit: model } : {}),
  }));
  return runCells({ course, tunables, students: 3, seed: 13, kappa: 1, targets: [5] }, cells);
}

const strip = (rows: Row[]) => rows.map(({ quit: _, earlyQuits: __, ...row }) => row);

describe("early quitting (#572)", () => {
  it.each([
    { followStopRule: false, endOnWin: true },
    { followStopRule: true, endOnWin: false },
  ])("leaves runs unchanged with a zero chance (%o)", async (settings) => {
    const plain = await run(undefined, settings);
    const zero = await run(quit(0, 2, 2), settings);
    expect(strip(zero)).toEqual(strip(plain));
    for (const row of plain) {
      expect(row.quit).toBeNull();
      expect(row.earlyQuits).toBeUndefined();
    }
    for (const row of zero) expect(row.earlyQuits).toBe(0);
  });

  it("ends sessions early and shortens study when students quit", async () => {
    const plain = await run(undefined);
    const quitting = await run(quit(0.5));
    const total = (rows: Row[], f: (r: Row) => number) => rows.reduce((a, r) => a + f(r), 0);
    expect(total(quitting, (r) => r.earlyQuits!)).toBeGreaterThan(0);
    for (const row of quitting) expect(row.earlyQuits!).toBeLessThanOrEqual(row.sessions);
    expect(total(quitting, (r) => r.questions)).toBeLessThan(total(plain, (r) => r.questions));
    expect(total(quitting, (r) => r.minutesStudied)).toBeLessThan(
      total(plain, (r) => r.minutesStudied),
    );
  });

  it("runs every rule with quitting on", async () => {
    const tunables = await loadTunables();
    const cells: Cell[] = POLICIES.map((policy) => ({
      model: "matched",
      daysToExam: 4,
      policy,
      breaks: "fixed",
      followStopRule: true,
      endOnWin: true,
      sweepName: "none",
      quit: quit(0.05, 1, 0.5),
    }));
    const rows = runCells(
      { course, tunables, students: 2, seed: 3, kappa: 1, targets: [5] },
      cells,
    );
    for (const row of rows) {
      expect(row.examMarks).toBeGreaterThanOrEqual(0);
      expect(row.examMarks).toBeLessThanOrEqual(100);
    }
  });

  it("reports each rule against the same students with no early quitting", async () => {
    const rows = [...(await run(undefined)), ...(await run(quit(0.2, 1)))];
    const stats = quitEffects(rows);
    expect(stats.map((s) => s.policy).sort()).toEqual(["full-v1", "random"]);
    for (const stat of stats) {
      expect(stat.n).toBe(3);
      expect(stat.earlyQuitShare).toBeGreaterThan(0);
      expect(stat.cell).not.toContain("quit");
    }
    const report = renderReport(rows, [5]);
    expect(report).toContain("## Early quitting");
    expect(report).toContain("quit 0.2 per answer, +1 after wrong, +0 per difficulty");
    expect(renderReport(rows.toReversed(), [5])).toBe(report);
    const plain = await run(undefined);
    expect(renderReport(plain, [5])).not.toContain("## Early quitting");
    const older = plain.map(({ quit: _, ...row }) => row);
    expect(renderReport(older, [5])).toBe(renderReport(plain, [5]));
  });
});

describe("quit model", () => {
  it("raises the chance after a wrong mark and on harder items, on the log-odds scale", () => {
    expect(quitChance(quit(0), true, 3)).toBe(0);
    expect(quitChance(quit(0.05), false, 0)).toBeCloseTo(0.05, 12);
    expect(quitChance(quit(0.05, 1), true, 0)).toBeGreaterThan(0.05);
    expect(quitChance(quit(0.05, 1), false, 0)).toBeCloseTo(0.05, 12);
    expect(quitChance(quit(0.05, 0, 1), false, 1)).toBeGreaterThan(
      quitChance(quit(0.05, 0, 1), false, -1),
    );
    // Odds multiply: log-odds +log 2 doubles the odds.
    const odds = (p: number) => p / (1 - p);
    expect(odds(quitChance(quit(0.05, Math.log(2)), true, 0))).toBeCloseTo(2 * odds(0.05), 12);
  });

  it("sweeps every combination and rejects values outside their range", () => {
    expect(quitGrid([0, 0.02], [0, 1], [0])).toHaveLength(4);
    expect(() => validateQuitModel(quit(1))).toThrow(/per answer/);
    expect(() => validateQuitModel(quit(-0.1))).toThrow(/per answer/);
    expect(() => validateQuitModel(quit(0.1, NaN))).toThrow(/finite/);
  });
});
