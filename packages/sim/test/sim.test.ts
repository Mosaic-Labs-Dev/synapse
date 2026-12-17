import { describe, expect, it } from "vitest";
import { Fsrs, loadTunables } from "@synapse/core";
import {
  courseItems,
  dirichletMarks,
  paperMarks,
  parsePapers,
  parseReviewMap,
} from "../src/course.js";
import { runCells } from "../src/experiment.js";
import { optionsFor, POLICIES } from "../src/policies.js";
import { paired, renderReport } from "../src/report.js";
import { ActivationMemory, EVIDENCE, PowerLawMemory, STUDENT_MODELS } from "../src/students.js";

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

const course = (() => {
  const map = parseReviewMap(MAP);
  return { ...map, papers: parsePapers(PAPERS, map.items) };
})();

describe("course loader", () => {
  it("reads items, links and tagged paper parts", () => {
    expect(course.items.map((i) => i.id)).toEqual(["1.1.1", "1.1.2", "1.1.3", "2.1.1", "2.1.2"]);
    expect(course.links).toHaveLength(3);
    expect(course.links[1]).toMatchObject({ confidence: 0.75, ambiguous: true });
    expect(course.papers.map((p) => p.parts.length)).toEqual([2, 1]);
  });

  it("weights marks by the Dirichlet rule (ADR-0059) and sums to the total", () => {
    const ids = course.items.map((i) => i.id);
    const marks = dirichletMarks(ids, course.papers, 1, 100);
    const total = [...marks.values()].reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(100, 9);
    expect(marks.get("1.1.1")!).toBeGreaterThan(marks.get("1.1.2")!);
    expect(paperMarks(course.papers[1]!, 100).get("1.1.1")).toBeCloseTo(100, 9);
  });

  it("builds prerequisites and dependents", () => {
    const items = courseItems(course.items, course.links, new Map(), new Map());
    const divider = items.find((i) => i.id === "1.1.3")!;
    expect(divider.prerequisites.map((p) => p.itemId)).toEqual(["1.1.1", "1.1.2"]);
    expect(items.find((i) => i.id === "1.1.1")!.dependents).toEqual(["1.1.3"]);
  });
});

describe("true students", () => {
  it("power-law memory fades and is refreshed by practice", () => {
    const memory = new PowerLawMemory();
    const day = (n: number) => new Date(Date.UTC(2027, 0, 1) + n * 86400000);
    const once = memory.start(day(0));
    expect(memory.recall(once, day(1))).toBeCloseTo(0.9, 1);
    expect(memory.recall(once, day(10))).toBeLessThan(memory.recall(once, day(1)));
    const twice = memory.review(once, "good", day(5));
    expect(memory.recall(twice, day(10))).toBeGreaterThan(memory.recall(once, day(10)));
  });

  it("activation memory rewards spacing over massing and counts no trace twice", () => {
    const origin = Date.UTC(2027, 0, 1);
    const memory = new ActivationMemory(EVIDENCE.activationMemory, origin);
    const at = (day: number, minute = 0) => new Date(origin + day * 86400000 + minute * 60000);
    const once = memory.start(at(0));
    // A trace made at this instant is not yet in memory.
    expect(memory.recall(once, at(0))).toBe(0);
    expect(memory.recall(once, at(0, 1))).toBeGreaterThan(memory.recall(once, at(1)));
    let massed = once;
    let spaced = once;
    for (let i = 1; i < 3; i++) {
      massed = memory.review(massed, "good", at(0, i));
      spaced = memory.review(spaced, "good", at(i));
    }
    // Massed practice raises activation, so later traces decay faster.
    const decays = (massed as { decays: number[] }).decays;
    expect(decays[2]!).toBeGreaterThan(decays[0]!);
    expect(memory.recall(spaced, at(9))).toBeGreaterThan(memory.recall(massed, at(7)));
  });
});

describe("runner", () => {
  it("varies only full-v1 projections and keeps the due baseline fixed", async () => {
    const tunables = await loadTunables();
    const fsrs = Fsrs.fromTunables(tunables);
    const shorter = fsrs.recall(1, 0.5);
    const longer = fsrs.recall(1, 2);
    const config = { course, tunables, students: 2, seed: 3, kappa: 1, targets: [5] };
    const cells = (["full-v1", "full-v0", "fsrs-due"] as const).map((policy) => ({
      model: "matched" as const,
      daysToExam: 3,
      policy,
      breaks: "fixed" as const,
      followStopRule: false,
      sweepName: "C37",
    }));
    const run = (v1Retention: number) => runCells({ ...config, v1Retention }, cells);
    const a = run(shorter);
    const b = run(longer);
    const marks = (rows: typeof a) =>
      rows.filter((r) => r.policy === "full-v1").map((r) => r.examMarks);
    const controls = (rows: typeof a) =>
      rows.filter((r) => r.policy !== "full-v1").map(({ sweepName: _, ...r }) => r);

    expect(marks(a)).not.toEqual(marks(b));
    expect(controls(a)).toEqual(controls(b));
    expect(optionsFor("full-v1").plannedRetention).toBe(0.9);
    expect(optionsFor("fsrs-due", shorter).plannedRetention).toBe(0.9);
    expect(paired([...a, ...b], "full-v1", "full-v0").size).toBe(2);
    expect(run(shorter)).toEqual(a);
    for (const invalid of [0, 1, NaN, Infinity]) {
      expect(() => optionsFor("full-v1", invalid)).toThrow(RangeError);
    }
  });

  // One test per student model, so each stays well inside the default timeout
  // when checks run side by side (#208). A model's rows don't depend on which
  // other models run.
  it.each(STUDENT_MODELS)(
    "runs every rule for the %s student model, reproducibly",
    async (model) => {
      const tunables = await loadTunables();
      const config = { course, tunables, students: 2, seed: 3, kappa: 1, targets: [5] };
      const cells = POLICIES.map((policy) => ({
        model,
        daysToExam: 4,
        policy,
        breaks: "fixed" as const,
        followStopRule: false,
        sweepName: "none",
      }));
      const rows = runCells(config, cells);
      expect(rows).toHaveLength(2 * POLICIES.length);
      for (const row of rows) {
        expect(row.examMarks).toBeGreaterThanOrEqual(0);
        expect(row.examMarks).toBeLessThanOrEqual(100);
      }
      expect(runCells(config, cells.slice(0, 3))).toEqual(
        rows.filter((r, i) => i % cells.length < 3),
      );
      expect(paired(rows, "full-v1", "random").size).toBe(1);
      expect(renderReport(rows, [5])).toContain("ADR-0051 beats random");
    },
  );
});

describe("worlds and session rules", () => {
  it("runs both worlds, with and without ending on a win", async () => {
    const tunables = await loadTunables();
    const cells = (endOnWin: boolean) =>
      (["full-v1", "no-teaching-switch-costs"] as const).map((policy) => ({
        model: "matched" as const,
        daysToExam: 4,
        policy,
        breaks: "fixed" as const,
        followStopRule: false,
        endOnWin,
        sweepName: "none",
      }));
    for (const world of ["evidence", "run-001"] as const) {
      const config = { course, tunables, students: 2, seed: 5, kappa: 1, targets: [5], world };
      const plain = runCells(config, cells(false));
      const win = runCells(config, cells(true));
      for (const row of [...plain, ...win]) {
        expect(row.world).toBe(world);
        // The cost ablation still teaches untaught items.
        expect(row.lessons).toBeGreaterThan(0);
      }
      const rate = (rows: typeof plain) =>
        rows.reduce((s, r) => s + r.sessionsEndingOnWin, 0) /
        Math.max(
          1,
          rows.reduce((s, r) => s + r.sessions, 0),
        );
      expect(rate(win)).toBeGreaterThanOrEqual(rate(plain));
    }
  });
});
