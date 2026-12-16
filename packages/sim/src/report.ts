// Turns result rows into a markdown report with paired comparisons (ADR-0055).

import type { Row } from "./experiment.js";

export interface Comparison {
  /** What the comparison tests, such as "ADR-0053 sampling". */
  label: string;
  rule: string;
  against: string;
}

/** The comparisons each pending ADR is judged on. */
export const COMPARISONS: Comparison[] = [
  { label: "ADR-0051 beats random", rule: "full-v1", against: "random" },
  { label: "ADR-0051 beats FSRS due-only", rule: "full-v1", against: "fsrs-due" },
  { label: "ADR-0051 beats old greedy", rule: "full-v1", against: "old-greedy" },
  { label: "C37 version 1 beats version 0", rule: "full-v1", against: "full-v0" },
  {
    label: "ADR-0053 sampling beats point estimates",
    rule: "full-v1",
    against: "greedy-no-sampling",
  },
  {
    label: "ADR-0052 prerequisite credit helps",
    rule: "full-v1",
    against: "no-prerequisite-credit",
  },
  {
    label: "ADR-0065 teaching and switching costs help",
    rule: "full-v1",
    against: "no-teaching-switch-costs",
  },
  { label: "ADR-0066 per-format gains help", rule: "full-v1", against: "flat-format-gains" },
];

export interface PairedStat {
  n: number;
  meanDifference: number;
  low: number;
  high: number;
}

// Older JSONL results lack these two fields. Keep unknown settings separate from explicit ones.
type LaterFields = "world" | "endOnWin" | "formatCounts";
export type ReportRow = Omit<Row, LaterFields> & Partial<Pick<Row, LaterFields>>;

export function cellKey(row: ReportRow): string {
  return [
    row.model,
    `${row.daysToExam} days`,
    `breaks ${row.breaks}`,
    `stop rule ${row.followStopRule}`,
    `world ${row.world ?? "unrecorded"}`,
    `end on win ${row.endOnWin ?? "unrecorded"}`,
    `sweep ${JSON.stringify(row.sweepName)}`,
  ].join(", ");
}

type Students = Map<number, ReportRow>;
type Policies = Map<string, Students>;

/** runCells assigns each student one paper and one outcome per policy within a condition. */
function groupRows(rows: readonly ReportRow[]): Map<string, Policies> {
  const cells = new Map<string, Policies>();
  // Stable summation order for the paired intervals and summaries.
  for (const row of rows.toSorted((a, b) => a.student - b.student)) {
    const key = cellKey(row);
    if (!cells.has(key)) cells.set(key, new Map());
    const policies = cells.get(key)!;
    if (!policies.has(row.policy)) policies.set(row.policy, new Map());
    const students = policies.get(row.policy)!;
    if (students.has(row.student)) {
      throw new Error(`Duplicate result for student ${row.student}, ${row.policy}, ${key}`);
    }
    students.set(row.student, row);
  }
  return cells;
}

function compare(cells: Map<string, Policies>, rule: string, against: string) {
  const stats = new Map<string, PairedStat>();
  const insufficient = new Map<string, number>();
  for (const [k, policies] of cells) {
    const a = policies.get(rule);
    const b = policies.get(against);
    if (!a && !b) continue;
    const diffs: number[] = [];
    if (a && b) {
      for (const [student, row] of a) {
        const other = b.get(student);
        if (other && row.heldOutPaper && row.heldOutPaper === other.heldOutPaper) {
          diffs.push(row.examMarks - other.examMarks);
        }
      }
    }
    if (diffs.length < 2) {
      insufficient.set(k, diffs.length);
      continue;
    }
    const mean = diffs.reduce((x, y) => x + y, 0) / diffs.length;
    const sd = Math.sqrt(diffs.reduce((x, y) => x + (y - mean) ** 2, 0) / (diffs.length - 1));
    const half = (1.96 * sd) / Math.sqrt(diffs.length);
    stats.set(k, { n: diffs.length, meanDifference: mean, low: mean - half, high: mean + half });
  }
  return { stats, insufficient };
}

/** Paired difference in exam marks (rule − against) where an interval can be estimated. */
export function paired(
  rows: readonly ReportRow[],
  rule: string,
  against: string,
): Map<string, PairedStat> {
  return compare(groupRows(rows), rule, against).stats;
}

function tableCell(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replace(/[\r\n]+/g, " ");
}

function verdict(stat: PairedStat): string {
  if (stat.low > 0) return "better";
  if (stat.high < 0) return "worse";
  return "tie";
}

const fmt = (x: number, digits = 2) => (Number.isFinite(x) ? x.toFixed(digits) : "–");

function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN;
}

/** A markdown report: per-cell summaries and the ADR comparisons. */
export function renderReport(rows: readonly ReportRow[], targets: readonly number[]): string {
  const lines: string[] = ["# Selector simulation results", ""];
  lines.push(
    `${rows.length} runs. Marks are expected marks out of 100 on the held-out real paper.`,
    "",
  );

  lines.push("## Verdicts (paired difference in exam marks, 95% interval)", "");
  const cells = groupRows(rows);
  const policies = new Set<string>(rows.map((row) => row.policy));
  for (const c of COMPARISONS) {
    if (!policies.has(c.rule) || !policies.has(c.against)) continue;
    const { stats, insufficient } = compare(cells, c.rule, c.against);
    const outcomes = [...stats.values()].map(verdict);
    const wins = outcomes.filter((v) => v === "better").length;
    const losses = outcomes.filter((v) => v === "worse").length;
    const ties = outcomes.length - wins - losses;
    const cellsCompared = stats.size + insufficient.size;
    // The reporter applies ADR-0055's per-model requirement to each scenario.
    // Missing pairs cannot undo a tie or loss.
    const result = losses || ties ? "does not pass" : insufficient.size ? "incomplete" : "PASSES";
    const counts = [`better in ${wins} of ${cellsCompared} cells`, `worse in ${losses}`];
    if (ties) counts.push(`tied in ${ties}`);
    if (insufficient.size) counts.push(`insufficient pairs in ${insufficient.size}`);
    lines.push(
      `### ${c.label}: ${result} (${counts.join(", ")})`,
      "",
      "| Student model and scenario | Pairs | Difference | 95% interval | Result |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const [k, s] of [...stats].sort()) {
      lines.push(
        `| ${tableCell(k)} | ${s.n} | ${fmt(s.meanDifference)} | ${fmt(s.low)} to ${fmt(s.high)} | ${verdict(s)} |`,
      );
    }
    for (const [key, count] of [...insufficient].sort()) {
      lines.push(`| ${tableCell(key)} | ${count} | – | – | insufficient pairs |`);
    }
    lines.push("");
  }

  lines.push("## Every rule, per cell", "");
  const groups = new Map<string, ReportRow[]>();
  for (const [condition, byPolicy] of cells) {
    for (const [policy, students] of byPolicy) {
      groups.set(`${condition}, ${policy}`, [...students.values()]);
    }
  }
  const header = [
    "Cell",
    "n",
    "Mean marks",
    "Worst 10%",
    ...targets.map((t) => `Median min to ${t}`),
    "Minutes studied",
    "Sessions ending on a win",
    "Marks 30 days after",
    "Lessons / reviews / questions",
    "Mean hops",
    "Calibration error",
  ];
  lines.push(`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`);
  for (const [k, g] of [...groups].sort()) {
    const marks = g.map((r) => r.examMarks);
    const toTarget = targets.map((_, i) => {
      const v = g.map((r) => r.minutesToTarget[i] ?? Infinity);
      return fmt(quantile(v, 0.5), 0);
    });
    const sessions = g.reduce((a, r) => a + r.sessions, 0);
    const wins = g.reduce((a, r) => a + r.sessionsEndingOnWin, 0);
    lines.push(
      `| ${[
        tableCell(k),
        g.length,
        fmt(mean(marks)),
        fmt(quantile(marks, 0.1)),
        ...toTarget,
        fmt(mean(g.map((r) => r.minutesStudied)), 0),
        sessions ? `${Math.round((100 * wins) / sessions)}%` : "–",
        fmt(mean(g.map((r) => r.marksAfter30Days))),
        `${fmt(mean(g.map((r) => r.lessons)), 0)} / ${fmt(mean(g.map((r) => r.reviews)), 0)} / ${fmt(mean(g.map((r) => r.questions)), 0)}`,
        fmt(mean(g.map((r) => r.meanHops))),
        fmt(mean(g.map((r) => r.calibrationError)), 3),
      ].join(" | ")} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
