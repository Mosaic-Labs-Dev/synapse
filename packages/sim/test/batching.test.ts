import { describe, expect, it } from "vitest";
import { loadTunables } from "@vanilla/core";
import {
  batchingGrid,
  parseLatency,
  validateBatching,
  type Batching,
  type BatchMode,
} from "../src/batching.js";
import { parsePapers, parseReviewMap } from "../src/course.js";
import { runCells, type Cell, type Row } from "../src/experiment.js";
import { POLICIES, type Policy } from "../src/policies.js";
import { batchingEffects, renderReport } from "../src/report.js";
import type { BreakRule } from "../src/simulate.js";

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

// Test inputs only, chosen to exercise the code; they are not estimates.
const batch = (
  size: number,
  refillAt: number,
  latencyMinutes: number[],
  mode: BatchMode = "write-time",
): Batching => ({ mode, size, refillAt, latencyMinutes });

interface Options {
  policies?: readonly Policy[];
  breaks?: BreakRule;
  followStopRule?: boolean;
  endOnWin?: boolean;
}

async function run(batching: Batching | undefined, options: Options = {}) {
  const tunables = await loadTunables();
  const cells: Cell[] = (options.policies ?? ["full-v1", "random"]).map((policy) => ({
    model: "matched",
    daysToExam: 5,
    policy,
    breaks: options.breaks ?? "fixed",
    followStopRule: options.followStopRule ?? false,
    endOnWin: options.endOnWin ?? true,
    sweepName: "none",
    ...(batching ? { batching } : {}),
  }));
  return runCells({ course, tunables, students: 3, seed: 11, kappa: 1, targets: [5] }, cells);
}

const strip = (rows: Row[]) => rows.map(({ batching: _, batchStats: __, ...row }) => row);

describe("batched selection (#469)", () => {
  // One test per setting, so each stays well inside the default timeout (#208).
  it.each([
    { followStopRule: false, breaks: "fixed" as const },
    { followStopRule: true, breaks: "fixed" as const },
    { followStopRule: false, breaks: "focus-model" as const },
    { followStopRule: true, breaks: "focus-model" as const },
  ])(
    "reproduces one-at-a-time results with batches of 1, refill at 0 and no latency ($breaks breaks, stop rule $followStopRule)",
    async (settings) => {
      const options = { policies: POLICIES, ...settings };
      const plain = await run(undefined, options);
      const batched = await run(batch(1, 0, [0]), options);
      expect(strip(batched)).toEqual(strip(plain));
    },
  );

  it("adds no batch fields to runs without batching", async () => {
    for (const row of await run(undefined)) {
      expect(row.batching).toBeNull();
      expect(row.batchStats).toBeUndefined();
    }
  });

  it("counts waits as study minutes when batches take time", async () => {
    for (const row of await run(batch(1, 0, [2]))) {
      const stats = row.batchStats!;
      expect(stats.waitingMinutes).toBeGreaterThan(0);
      // Every answered question waited for its own batch of 1.
      expect(stats.refills).toBe(stats.shown + stats.unshown);
      // A wait is at most the latency; a break can cover part of it.
      expect(stats.waitingMinutes).toBeLessThanOrEqual(2 * stats.refills + 1e-9);
    }
  });

  it("writes batches of distinct items and accounts for every prepared question", async () => {
    for (const mode of ["write-time", "show-time"] as const) {
      for (const row of await run(batch(3, 1, [0.5, 1], mode), { endOnWin: false })) {
        const stats = row.batchStats!;
        expect(stats.refills).toBeGreaterThan(0);
        expect(stats.prepared).toBeLessThanOrEqual(3 * stats.refills);
        expect(stats.shown + stats.unshown).toBe(stats.prepared);
        expect(stats.shown).toBe(row.questions);
        expect(stats.stale).toBeLessThanOrEqual(stats.shown);
        // Fewer refills than questions: one AI turn writes several.
        expect(stats.refills).toBeLessThan(row.questions);
      }
    }
  });

  it("draws latency on its own stream, so the sample alone decides waits", async () => {
    const a = await run(batch(2, 0, [0.5]));
    const b = await run(batch(2, 0, [0.5]));
    expect(a).toEqual(b);
  });

  it("reports each rule against the same students one question at a time", async () => {
    const rows = [...(await run(undefined)), ...(await run(batch(3, 1, [1])))];
    const stats = batchingEffects(rows);
    expect(stats.map((s) => s.policy).sort()).toEqual(["full-v1", "random"]);
    for (const stat of stats) {
      expect(stat.n).toBe(3);
      expect(stat.waitingMinutes).toBeGreaterThan(0);
      expect(stat.cell).not.toContain("batches of");
    }
    const report = renderReport(rows, [5]);
    expect(report).toContain("## Batched selection");
    expect(report).toContain("batches of 3 refilled at 1 left, write-time");
    expect(renderReport(rows.toReversed(), [5])).toBe(report);
    // Unbatched rows alone add no section; rows from before batching still render.
    const plain = await run(undefined);
    expect(renderReport(plain, [5])).not.toContain("## Batched selection");
    const older = plain.map(({ batching: _, ...row }) => row);
    expect(renderReport(older, [5])).toBe(renderReport(plain, [5]));
  });
});

describe("batching inputs", () => {
  it("reads latency samples per batch size", () => {
    expect(parseLatency('{"1":[0.2],"3":[0.4,0.6]}')).toEqual({ "1": [0.2], "3": [0.4, 0.6] });
    expect(() => parseLatency("[]")).toThrow(/JSON object/);
    expect(() => parseLatency('{"0":[1]}')).toThrow(/batch size/);
    expect(() => parseLatency('{"2":[]}')).toThrow(/non-empty/);
    expect(() => parseLatency('{"2":[-1]}')).toThrow(/0 or more/);
  });

  it("crosses modes, sizes and refill points, each size with its own latency", () => {
    const grid = batchingGrid(["write-time", "show-time"], [2, 3], [0, 1], {
      "2": [0.1],
      "3": [0.3],
    });
    expect(grid).toHaveLength(8);
    expect(grid.filter((b) => b.size === 3).every((b) => b.latencyMinutes[0] === 0.3)).toBe(true);
    expect(() => batchingGrid(["write-time"], [4], [0], { "2": [0.1] })).toThrow(/size 4/);
    expect(() => batchingGrid(["later"], [2], [0], { "2": [0.1] })).toThrow(/--batch-mode/);
  });

  it("rejects a refill point at or above the batch size", () => {
    expect(() => validateBatching(batch(2, 2, [0]))).toThrow(/refill point/);
    expect(() => validateBatching(batch(0, 0, [0]))).toThrow(/batch size/);
    expect(() => validateBatching(batch(2, 1, []))).toThrow(/latency/);
  });
});
