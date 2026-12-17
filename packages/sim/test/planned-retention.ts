// Offline sensitivity study for #284. See docs/research/284-planned-retention.md.
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, Fsrs, loadTunables } from "@vanilla/core";
import type { Course } from "../src/course.js";
import { runCells, type Cell, type Row } from "../src/experiment.js";
import { optionsFor } from "../src/policies.js";
import { paired } from "../src/report.js";
import { STUDENT_MODELS } from "../src/students.js";

// Each topic repeats the three-item prerequisite pattern from sim.test.ts.
// Swap which topics test applications versus foundations on the two papers.
const course: Course = { items: [], links: [], papers: [] };
for (const year of [2023, 2024]) course.papers.push({ name: String(year), year, parts: [] });
for (const topic of ["1", "2", "3", "4"]) {
  const left = topic + ".1.1";
  const right = topic + ".1.2";
  const application = topic + ".1.3";
  for (const id of [left, right, application]) course.items.push({ id, topic, label: id });
  course.links.push(
    { from: left, to: application, confidence: 0.95, ambiguous: false },
    { from: right, to: application, confidence: 0.75, ambiguous: true },
  );
  for (const [i, paper] of course.papers.entries()) {
    const primary = Number(topic) % 2 === i ? [application] : [left, right];
    paper.parts.push({ share: 1 / 4, primary });
  }
}

const tunables = await loadTunables();
const fsrs = Fsrs.fromTunables(tunables);
const config = { course, tunables, students: 16, seed: 1, kappa: 1, targets: [10, 20] };
const controls = ["full-v0", "fsrs-due", "random", "old-greedy"] as const;
const baseline = DEFAULT_OPTIONS.plannedRetention;
assert.equal(baseline, 0.9);
const scenarios = [3, 21, 90];
const intervals = [0.5, 1, 2]; // Fast, standard and slow clocks (C41), in stability units.
const retentions = intervals.map((days) => fsrs.recall(1, days));
console.log({ retentions, baseline });
for (const daysToExam of scenarios) {
  for (const model of STUDENT_MODELS) {
    const cells: Cell[] = [...controls, "full-v1" as const].map((policy) => ({
      policy,
      model,
      daysToExam,
      breaks: "fixed",
      followStopRule: false,
      endOnWin: true,
      sweepName: "C37",
    }));
    let reference: Omit<Row, "sweepName">[] | undefined;
    for (const v1Retention of retentions) {
      assert.equal(optionsFor("fsrs-due", v1Retention).plannedRetention, baseline);
      const rows = runCells({ ...config, v1Retention }, cells);
      const fixed = rows
        .filter((r) => r.policy !== "full-v1")
        .map(({ sweepName: _, ...row }) => row);
      reference ??= fixed;
      assert.deepEqual(fixed, reference);
      const comparison = Object.fromEntries(
        controls.map((policy) => {
          const [stats] = paired(rows, "full-v1", policy).values();
          assert.equal(stats?.n, config.students);
          return [policy, stats];
        }),
      );
      const summaries = cells.map(({ policy }) => {
        const group = rows.filter((r) => r.policy === policy);
        const sum = (f: (r: Row) => number) => group.reduce((total, r) => total + f(r), 0);
        const mean = (f: (r: Row) => number) => sum(f) / group.length;
        return {
          policy,
          exam: mean((r) => r.examMarks),
          minutes: mean((r) => r.minutesStudied),
          after30: mean((r) => r.marksAfter30Days),
          win: sum((r) => r.sessionsEndingOnWin) / sum((r) => r.sessions),
          targets: config.targets.map((marks, i) => {
            const times = group.flatMap((r) => r.minutesToTarget[i] ?? []);
            return {
              marks,
              reached: times.length,
              meanWhenReached: times.length
                ? times.reduce((a, b) => a + b, 0) / times.length
                : null,
            };
          }),
        };
      });
      console.log(JSON.stringify({ daysToExam, model, v1Retention, comparison, summaries }));
    }
  }
}
