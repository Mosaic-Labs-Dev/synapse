import { describe, expect, it } from "vitest";
import { loadTunables, PRACTICE_FORMATS } from "@synapse/core";
import { parsePapers, parseReviewMap } from "../src/course.js";
import { runCells, type Cell } from "../src/experiment.js";
import { markingErrorEffects, renderReport } from "../src/report.js";
import { expectedPracticeGain, parseMarkingError, type MarkingError } from "../src/simulate.js";

const MAP = `
## Topic 1: Circuits

- **[1.1.1] Ohm's law** (lecture, p. 1)
- **[1.1.2] Series resistance** (lecture, p. 2)
- **[1.1.3] Voltage divider** (lecture, p. 3)

| Needs (prerequisite) | To do (item) | Confidence | Ambiguous? | Why | Correct? | Direct? |
| --- | --- | --- | --- | --- | --- | --- |
| [1.1.1] Ohm's law | [1.1.3] Voltage divider | 0.95 |  | uses it | | |
`;

const PAPERS = `
### paper-a.pdf (2023)

| Part | Share of paper | Asks | Primary items | Other items |
| --- | --- | --- | --- | --- |
| Q1 | 60.0% | Divider | Voltage divider | Ohm's law |
| Q2 | 40.0% | Series | Series resistance |  |

### paper-b.pdf (2024)

| Part | Share of paper | Asks | Primary items | Other items |
| --- | --- | --- | --- | --- |
| Q1 | 100.0% | Ohm | Ohm's law |  |
`;

const course = (() => {
  const map = parseReviewMap(MAP);
  return { ...map, papers: parsePapers(PAPERS, map.items) };
})();

// Every format gets the same rates; the test values are extremes, not estimates.
const everywhere = (falsePositive: number, falseNegative: number): MarkingError =>
  Object.fromEntries(PRACTICE_FORMATS.map((f) => [f, { falsePositive, falseNegative }]));

async function run(markingError?: MarkingError) {
  const tunables = await loadTunables();
  const cells: Cell[] = (["full-v1", "random"] as const).map((policy) => ({
    model: "matched",
    daysToExam: 5,
    policy,
    breaks: "fixed",
    followStopRule: false,
    endOnWin: true,
    sweepName: "none",
    ...(markingError ? { markingError } : {}),
  }));
  return runCells({ course, tunables, students: 3, seed: 7, kappa: 1, targets: [5] }, cells);
}

describe("marking errors in the simulated world (#178)", () => {
  it("leaves every run unchanged when the rates are zero", async () => {
    const clean = await run();
    const zero = await run(everywhere(0, 0));
    const strip = (rows: typeof clean) => rows.map(({ markingError: _, ...row }) => row);
    expect(strip(zero)).toEqual(strip(clean));
    for (const row of clean) {
      expect(row.markingError).toBeNull();
      expect(row.misMarked).toBe(0);
    }
  });

  it("feeds the app the mark, not the true answer", async () => {
    // Every answer marked wrong: no session can end on a win, and every answer
    // the student got right is counted as mis-marked.
    const allWrong = await run(everywhere(0, 1));
    for (const row of allWrong) {
      expect(row.sessionsEndingOnWin).toBe(0);
      expect(row.misMarked).toBeGreaterThan(0);
    }
    // Every answer marked right: every session ends on a win.
    const allRight = await run(everywhere(1, 0));
    for (const row of allRight) expect(row.sessionsEndingOnWin).toBe(row.sessions);
  });

  it("reports each rule against the same students marked without error", async () => {
    const rows = [...(await run()), ...(await run(everywhere(0.3, 0.3)))];
    const stats = markingErrorEffects(rows);
    expect(stats.map((s) => s.policy).sort()).toEqual(["full-v1", "random"]);
    for (const stat of stats) {
      expect(stat.n).toBe(3);
      expect(stat.misMarkedShare).toBeGreaterThan(0);
      expect(stat.misMarkedShare).toBeLessThan(1);
      expect(stat.cell).not.toContain("marking error");
    }
    const report = renderReport(rows, [5]);
    expect(report).toContain("## Marking errors");
    expect(renderReport(rows.toReversed(), [5])).toBe(report);
    // Error-free rows alone add no section; older rows without the fields still render.
    const clean = await run();
    expect(renderReport(clean, [5])).not.toContain("## Marking errors");
    const older = clean.map(({ markingError: _, misMarked: __, ...row }) => row);
    expect(renderReport(older, [5])).toBe(renderReport(clean, [5]));
  });
});

describe("parseMarkingError", () => {
  it("reads per-format rates", () => {
    expect(parseMarkingError('{"worded":{"falsePositive":0.1,"falseNegative":0}}')).toEqual({
      worded: { falsePositive: 0.1, falseNegative: 0 },
    });
  });

  it("rejects unknown formats, fields and rates outside 0 to 1", () => {
    expect(() => parseMarkingError("[]")).toThrow(/JSON object/);
    expect(() => parseMarkingError('{"essay":{"falsePositive":0,"falseNegative":0}}')).toThrow(
      /unknown format essay/,
    );
    expect(() =>
      parseMarkingError('{"worded":{"falsePositive":0,"falseNegative":0,"rate":1}}'),
    ).toThrow(/unknown fields/);
    expect(() => parseMarkingError('{"worded":{"falsePositive":1.5,"falseNegative":0}}')).toThrow(
      /falsePositive must be a number from 0 to 1/,
    );
    expect(() => parseMarkingError('{"worded":{"falsePositive":0}}')).toThrow(/falseNegative/);
  });
});

it("only credits wrong answers that receive corrective feedback", () => {
  expect(expectedPracticeGain(0.5, 1, 0)).toBe(1);
  expect(expectedPracticeGain(0.5, 1, 1)).toBe(0.5);
  expect(expectedPracticeGain(0.5, 1, 0.5)).toBe(0.75);
});
it("does not pair students from different seeds", async () => {
  const clean = await run();
  const noisy = (await run(everywhere(1, 0))).map((row) => ({ ...row, seed: 8 }));
  for (const stat of markingErrorEffects([...clean, ...noisy])) expect(stat.n).toBe(0);
});
