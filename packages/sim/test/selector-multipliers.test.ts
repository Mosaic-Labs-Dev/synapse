import { describe, expect, it } from "vitest";
import { loadTunables, settingsFromTunables } from "@synapse/core";
import { parsePapers, parseReviewMap } from "../src/course.js";
import { runCells, type Cell } from "../src/experiment.js";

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
`;

const course = (() => {
  const map = parseReviewMap(MAP);
  return { ...map, papers: parsePapers(PAPERS, map.items) };
})();

const cells: Cell[] = [
  {
    model: "matched",
    daysToExam: 4,
    policy: "full-v1",
    breaks: "fixed",
    followStopRule: false,
    endOnWin: true,
    sweepName: "none",
  },
];

describe("selector format multipliers (#370)", () => {
  it("counts every pick by format", async () => {
    const tunables = await loadTunables();
    const rows = runCells(
      { course, tunables, students: 2, seed: 2, kappa: 1, targets: [5] },
      cells,
    );
    for (const row of rows) {
      const counts = Object.entries(row.formatCounts);
      const questions = counts.filter(([k]) => k.startsWith("question:"));
      const lessons = counts.filter(([k]) => k.startsWith("lesson:"));
      expect(questions.reduce((a, [, n]) => a + n, 0)).toBe(row.questions);
      expect(lessons.reduce((a, [, n]) => a + n, 0)).toBe(row.lessons);
    }
  });

  it("changes only the selector's beliefs, not the true world", async () => {
    const tunables = await loadTunables();
    const config = { course, tunables, students: 2, seed: 2, kappa: 1, targets: [5] };
    const plain = runCells(config, cells);
    // The tunables' own values as an override change nothing.
    const settings = settingsFromTunables(tunables);
    const same = runCells(
      {
        ...config,
        selectorMultipliers: {
          question: settings.questionGainMultiplier,
          lesson: settings.lessonGainMultiplier,
        },
      },
      cells,
    );
    expect(same).toEqual(plain);
    // A selector that believes only worked examples teach picks only them,
    // while the true world is unchanged.
    const avoid = runCells(
      {
        ...config,
        selectorMultipliers: {
          lesson: { text: 0, "text-image": 0, video: 0, "faded-worked-example": 0 },
        },
      },
      cells,
    );
    const lessons = (rows: typeof plain) =>
      new Set(
        rows.flatMap((r) => Object.keys(r.formatCounts).filter((k) => k.startsWith("lesson:"))),
      );
    expect(lessons(plain)).not.toEqual(new Set(["lesson:worked-example"]));
    expect(lessons(avoid)).toEqual(new Set(["lesson:worked-example"]));
  });
});
