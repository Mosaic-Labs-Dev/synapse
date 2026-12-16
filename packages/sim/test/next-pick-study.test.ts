import { describe, expect, it } from "vitest";
import { loadTunables } from "@synapse/core";
import { parsePapers, parseReviewMap } from "../src/course.js";
import { runCells, type Cell } from "../src/experiment.js";
import { outcomes, runNextPickStudy, SHAPES, summarise } from "../src/next-pick-study.js";
import type { PickProbe } from "../src/simulate.js";

const MAP = `
## Topic 1: Circuits

- **[1.1.1] Ohm's law** (lecture, p. 1)
- **[1.1.2] Series resistance** (lecture, p. 2)
- **[1.1.3] Voltage divider** (lecture, p. 3)
- **[1.1.4] Power** (lecture, p. 4)

| Needs (prerequisite) | To do (item) | Confidence | Ambiguous? | Why | Correct? | Direct? |
| --- | --- | --- | --- | --- | --- | --- |
| [1.1.1] Ohm's law | [1.1.3] Voltage divider | 0.95 |  | uses it | | |
`;

const PAPERS = `
### paper-a.pdf (2023)

| Part | Share of paper | Asks | Primary items | Other items |
| --- | --- | --- | --- | --- |
| Q1 | 60.0% | Divider | Voltage divider | Ohm's law |
| Q2 | 40.0% | Power | Power; Series resistance |  |

### paper-b.pdf (2024)

| Part | Share of paper | Asks | Primary items | Other items |
| --- | --- | --- | --- | --- |
| Q1 | 100.0% | Ohm | Ohm's law |  |
`;

const course = (() => {
  const map = parseReviewMap(MAP);
  return { ...map, papers: parsePapers(PAPERS, map.items) };
})();

const cells: Cell[] = [
  {
    model: "matched",
    daysToExam: 3,
    policy: "full-v1",
    breaks: "fixed",
    followStopRule: false,
    sweepName: "none",
  },
];

describe("next-pick study (#493)", () => {
  it("probing leaves every run unchanged", async () => {
    const tunables = await loadTunables();
    const config = { course, tunables, students: 2, seed: 4, kappa: 1, targets: [5] };
    let probes = 0;
    const probed = runCells(
      {
        ...config,
        probe(probe) {
          probes++;
          for (const { shape } of SHAPES) {
            for (const o of outcomes(probe, shape) ?? []) probe.nextPick(o.updates, Math.random);
          }
        },
      },
      cells,
    );
    expect(probes).toBeGreaterThan(0);
    expect(probed).toEqual(runCells(config, cells));
  });

  it("enumerates outcomes whose probabilities sum to one", async () => {
    const tunables = await loadTunables();
    const seen: PickProbe[] = [];
    runCells(
      {
        course,
        tunables,
        students: 1,
        seed: 4,
        kappa: 1,
        targets: [5],
        probe: (p) => seen.push(p),
      },
      cells,
    );
    const counts = { binary: 2, rubric: 0, "two-items": 4 };
    for (const { shape } of SHAPES) {
      // The two-item shape needs a second item that can be practised without a lesson.
      const list = seen.map((p) => outcomes(p, shape)).find((l) => l !== null)!;
      const expected = shape.kind === "rubric" ? shape.parts + 1 : counts[shape.kind];
      expect(list).toHaveLength(expected);
      expect(list.reduce((a, o) => a + o.probability, 0)).toBeCloseTo(1, 12);
    }
  });

  it("summarises distinct next picks and hit rates, reproducibly", async () => {
    const tunables = await loadTunables();
    const config = { course, tunables, students: 2, seed: 4, kappa: 1, targets: [5] };
    const results = runNextPickStudy(config, cells);
    expect(runNextPickStudy(config, cells)).toEqual(results);
    for (const { name } of SHAPES) {
      const summary = summarise(results.get(name)!);
      expect(summary.picks).toBeGreaterThan(0);
      expect(summary.distinctShares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      expect(summary.meanDistinct).toBeGreaterThanOrEqual(1);
      expect(summary.meanDistinct).toBeLessThanOrEqual(summary.outcomes);
      for (const hit of [
        summary.meanHitOneStored,
        summary.meanHitOneFresh,
        summary.meanHitEachFresh,
      ]) {
        expect(hit).toBeGreaterThanOrEqual(0);
        expect(hit).toBeLessThanOrEqual(1 + 1e-12);
      }
    }
  });
});
