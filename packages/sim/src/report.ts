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

/** Paired difference in exam marks (rule − against) over the same students. */
export function paired(
  rows: readonly Row[],
  rule: string,
  against: string,
  key = cellKey,
): Map<string, PairedStat> {
  const byCell = new Map<string, { a: Map<number, number>; b: Map<number, number> }>();
  for (const row of rows) {
    if (row.policy !== rule && row.policy !== against) continue;
    const k = key(row);
    if (!byCell.has(k)) byCell.set(k, { a: new Map(), b: new Map() });
    const entry = byCell.get(k)!;
    (row.policy === rule ? entry.a : entry.b).set(row.student, row.examMarks);
  }
  const out = new Map<string, PairedStat>();
  for (const [k, { a, b }] of byCell) {
    const diffs = [...a].filter(([s]) => b.has(s)).map(([s, v]) => v - b.get(s)!);
    if (diffs.length < 2) continue;
    const mean = diffs.reduce((x, y) => x + y, 0) / diffs.length;
    const sd = Math.sqrt(diffs.reduce((x, y) => x + (y - mean) ** 2, 0) / (diffs.length - 1));
    const half = (1.96 * sd) / Math.sqrt(diffs.length);
    out.set(k, { n: diffs.length, meanDifference: mean, low: mean - half, high: mean + half });
  }
  return out;
}

export function cellKey(row: Row): string {
  return `${row.model} | ${row.daysToExam} days`;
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
export function renderReport(rows: readonly Row[], targets: readonly number[]): string {
  const lines: string[] = ["# Selector simulation results", ""];
  lines.push(
    `${rows.length} runs. Marks are expected marks out of 100 on the held-out real paper.`,
    "",
  );

  lines.push("## Verdicts (paired difference in exam marks, 95% interval)", "");
  for (const c of COMPARISONS) {
    const stats = paired(rows, c.rule, c.against);
    if (stats.size === 0) continue;
    const all = [...stats.values()];
    const passes = all.every((s) => s.low > 0);
    const losses = all.filter((s) => s.high < 0).length;
    lines.push(
      `### ${c.label}: ${passes ? "PASSES" : "does not pass"} (better in ${all.filter((s) => s.low > 0).length} of ${all.length} cells, worse in ${losses})`,
      "",
      "| Student model and scenario | n | Difference | 95% interval | Result |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const [k, s] of [...stats].sort()) {
      lines.push(
        `| ${k} | ${s.n} | ${fmt(s.meanDifference)} | ${fmt(s.low)} to ${fmt(s.high)} | ${verdict(s)} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Every rule, per cell", "");
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const k = `${cellKey(row)} | ${row.policy} | breaks ${row.breaks}${row.followStopRule ? ", follows stop rule" : ""}${row.sweepName !== "none" ? ` | ${row.sweepName}` : ""}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(row);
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
        k,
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
