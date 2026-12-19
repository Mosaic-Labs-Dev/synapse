// Turns result rows into a markdown report with paired comparisons (ADR-0055).

import type { Batching } from "./batching.js";
import type { Row } from "./experiment.js";
import { quitLabel } from "./quitting.js";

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

// Older JSONL results lack these fields. Keep unknown settings separate from explicit ones.
type LaterFields =
  | "world"
  | "endOnWin"
  | "markingError"
  | "misMarked"
  | "batching"
  | "quit"
  | "calendarDays"
  | "firstAnswers"
  | "firstAnswersCorrect";
export type ReportRow = Omit<Row, LaterFields> & Partial<Pick<Row, LaterFields>>;

export function cellKey(row: ReportRow): string {
  const key = baseKey(row);
  return row.markingError ? `${key}, marking error ${JSON.stringify(row.markingError)}` : key;
}

// The cell without its marking errors: the error-free run it is compared with.
function baseKey(row: ReportRow): string {
  return withQuit(row, withBatching(row, conditionKey(row)));
}

function withBatching(row: ReportRow, key: string): string {
  return row.batching ? `${key}, ${batchLabel(row.batching)}` : key;
}

function withQuit(row: ReportRow, key: string): string {
  return row.quit ? `${key}, ${quitLabel(row.quit)}` : key;
}

function withMarking(row: ReportRow, key: string): string {
  return row.markingError ? `${key}, marking error ${JSON.stringify(row.markingError)}` : key;
}

/** How a batched run's inputs read in the report. */
export function batchLabel(b: Batching): string {
  return `batches of ${b.size} refilled at ${b.refillAt} left, ${b.mode}, latency minutes ${JSON.stringify(b.latencyMinutes)}`;
}

// The cell without its marking errors or batching.
function conditionKey(row: ReportRow): string {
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

/**
 * What a cell's students realised, so a reader can see which world a verdict
 * came from: mean study minutes per calendar day (skipped days included) and
 * the share of first answers that were truly right. "–" for older results.
 */
export function realisedWorld(runs: readonly ReportRow[]): {
  minutesPerDay: number;
  firstAnswerAccuracy: number;
} {
  const timed = runs.filter((r) => r.calendarDays);
  const days = timed.reduce((a, r) => a + (r.calendarDays ?? 0), 0);
  const minutes = timed.reduce((a, r) => a + r.minutesStudied, 0);
  const first = runs.reduce((a, r) => a + (r.firstAnswers ?? 0), 0);
  const right = runs.reduce((a, r) => a + (r.firstAnswersCorrect ?? 0), 0);
  return {
    minutesPerDay: days ? minutes / days : NaN,
    firstAnswerAccuracy: first ? right / first : NaN,
  };
}

function realisedLabel(runs: readonly ReportRow[]): string {
  const { minutesPerDay, firstAnswerAccuracy } = realisedWorld(runs);
  return `${fmt(minutesPerDay, 1)} | ${Number.isFinite(firstAnswerAccuracy) ? `${fmt(100 * firstAnswerAccuracy, 1)}%` : "–"}`;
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

/** One rule under marking errors against the same rule and students marked without error. */
export interface MarkingErrorStat extends PairedStat {
  cell: string;
  policy: string;
  markingError: string;
  /** Share of answers whose mark disagreed with the true answer. */
  misMarkedShare: number;
}

/** Paired difference in exam marks caused by marking errors (#178), per rule and cell. */
export function markingErrorEffects(rows: readonly ReportRow[]): MarkingErrorStat[] {
  const clean = new Map<string, ReportRow>();
  for (const row of rows) {
    if (!row.markingError) clean.set(`${baseKey(row)}\n${row.policy}\n${row.student}`, row);
  }
  const groups = new Map<string, { rows: ReportRow[]; diffs: number[] }>();
  for (const row of rows.toSorted((a, b) => a.student - b.student)) {
    if (!row.markingError) continue;
    const key = [baseKey(row), row.policy, JSON.stringify(row.markingError)].join("\n");
    if (!groups.has(key)) groups.set(key, { rows: [], diffs: [] });
    const group = groups.get(key)!;
    group.rows.push(row);
    const base = clean.get(`${baseKey(row)}\n${row.policy}\n${row.student}`);
    if (base && base.seed === row.seed && base.heldOutPaper === row.heldOutPaper)
      group.diffs.push(row.examMarks - base.examMarks);
  }
  const stats: MarkingErrorStat[] = [];
  for (const [key, { rows: runs, diffs }] of groups) {
    const [cell, policy, markingError] = key.split("\n") as [string, string, string];
    const n = diffs.length;
    const m = n ? diffs.reduce((a, b) => a + b, 0) / n : NaN;
    const sd = n > 1 ? Math.sqrt(diffs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : NaN;
    const half = (1.96 * sd) / Math.sqrt(n);
    const questions = runs.reduce((a, r) => a + r.questions, 0);
    const misMarked = runs.reduce((a, r) => a + (r.misMarked ?? 0), 0);
    stats.push({
      cell,
      policy,
      markingError,
      n,
      meanDifference: m,
      low: m - half,
      high: m + half,
      misMarkedShare: questions ? misMarked / questions : NaN,
    });
  }
  return stats.sort((a, b) =>
    [a.cell, a.policy, a.markingError].join("\n") < [b.cell, b.policy, b.markingError].join("\n")
      ? -1
      : 1,
  );
}

/** One rule under batched selection against the same rule and students one question at a time. */
export interface BatchingStat extends PairedStat {
  cell: string;
  policy: string;
  batching: string;
  runs: number;
  /** Mean minutes studied, waits included. */
  minutesStudied: number;
  waitingMinutes: number;
  /** Batches written per run (AI turns). */
  refills: number;
  /** Share of shown questions that were stale. */
  staleShare: number;
  /** Share of prepared questions never shown. */
  unshownShare: number;
}

/**
 * Paired difference in exam marks from batched selection (#469), per rule and
 * cell. The day's study minutes are the same in both runs, so waits cost
 * study time (ADR-0003, ADR-0055).
 */
export function batchingEffects(rows: readonly ReportRow[]): BatchingStat[] {
  const unbatched = new Map<string, ReportRow>();
  const pairKey = (row: ReportRow) =>
    [
      withQuit(row, conditionKey(row)),
      JSON.stringify(row.markingError ?? null),
      row.policy,
      row.student,
    ].join("\n");
  for (const row of rows) if (!row.batching) unbatched.set(pairKey(row), row);
  const groups = new Map<string, { rows: ReportRow[]; diffs: number[] }>();
  for (const row of rows.toSorted((a, b) => a.student - b.student)) {
    if (!row.batching) continue;
    const cell = withMarking(row, withQuit(row, conditionKey(row)));
    const key = [cell, row.policy, batchLabel(row.batching)].join("\n");
    if (!groups.has(key)) groups.set(key, { rows: [], diffs: [] });
    const group = groups.get(key)!;
    group.rows.push(row);
    const base = unbatched.get(pairKey(row));
    if (base && base.seed === row.seed && base.heldOutPaper === row.heldOutPaper)
      group.diffs.push(row.examMarks - base.examMarks);
  }
  const stats: BatchingStat[] = [];
  for (const [key, { rows: runs, diffs }] of groups) {
    const [cell, policy, batching] = key.split("\n") as [string, string, string];
    const n = diffs.length;
    const m = n ? diffs.reduce((a, b) => a + b, 0) / n : NaN;
    const sd = n > 1 ? Math.sqrt(diffs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : NaN;
    const half = (1.96 * sd) / Math.sqrt(n);
    const sum = (f: (r: ReportRow) => number) => runs.reduce((a, r) => a + f(r), 0);
    const shown = sum((r) => r.batchStats?.shown ?? 0);
    const prepared = sum((r) => r.batchStats?.prepared ?? 0);
    stats.push({
      cell,
      policy,
      batching,
      runs: runs.length,
      n,
      meanDifference: m,
      low: m - half,
      high: m + half,
      minutesStudied: sum((r) => r.minutesStudied) / runs.length,
      waitingMinutes: sum((r) => r.batchStats?.waitingMinutes ?? 0) / runs.length,
      refills: sum((r) => r.batchStats?.refills ?? 0) / runs.length,
      staleShare: shown ? sum((r) => r.batchStats?.stale ?? 0) / shown : NaN,
      unshownShare: prepared ? sum((r) => r.batchStats?.unshown ?? 0) / prepared : NaN,
    });
  }
  return stats.sort((a, b) =>
    [a.cell, a.policy, a.batching].join("\n") < [b.cell, b.policy, b.batching].join("\n") ? -1 : 1,
  );
}

/** One rule with early quitting against the same rule and students with none. */
export interface QuitStat extends PairedStat {
  cell: string;
  policy: string;
  quit: string;
  runs: number;
  /** Share of sessions the student ended early. */
  earlyQuitShare: number;
  minutesStudied: number;
  /** Share of sessions ending on a right answer. */
  winShare: number;
}

/**
 * Paired difference in exam marks from early quitting (#572), per rule and
 * cell, so rules such as the ADR-0054 stop rule and ADR-0005 end on a win can
 * be compared with quitting on.
 */
export function quitEffects(rows: readonly ReportRow[]): QuitStat[] {
  const without = new Map<string, ReportRow>();
  const pairKey = (row: ReportRow) =>
    [withMarking(row, withBatching(row, conditionKey(row))), row.policy, row.student].join("\n");
  for (const row of rows) if (!row.quit) without.set(pairKey(row), row);
  const groups = new Map<string, { rows: ReportRow[]; diffs: number[] }>();
  for (const row of rows.toSorted((a, b) => a.student - b.student)) {
    if (!row.quit) continue;
    const cell = withMarking(row, withBatching(row, conditionKey(row)));
    const key = [cell, row.policy, quitLabel(row.quit)].join("\n");
    if (!groups.has(key)) groups.set(key, { rows: [], diffs: [] });
    const group = groups.get(key)!;
    group.rows.push(row);
    const base = without.get(pairKey(row));
    if (base && base.seed === row.seed && base.heldOutPaper === row.heldOutPaper)
      group.diffs.push(row.examMarks - base.examMarks);
  }
  const stats: QuitStat[] = [];
  for (const [key, { rows: runs, diffs }] of groups) {
    const [cell, policy, quit] = key.split("\n") as [string, string, string];
    const n = diffs.length;
    const m = n ? diffs.reduce((a, b) => a + b, 0) / n : NaN;
    const sd = n > 1 ? Math.sqrt(diffs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : NaN;
    const half = (1.96 * sd) / Math.sqrt(n);
    const sum = (f: (r: ReportRow) => number) => runs.reduce((a, r) => a + f(r), 0);
    const sessions = sum((r) => r.sessions);
    stats.push({
      cell,
      policy,
      quit,
      runs: runs.length,
      n,
      meanDifference: m,
      low: m - half,
      high: m + half,
      earlyQuitShare: sessions ? sum((r) => r.earlyQuits ?? 0) / sessions : NaN,
      minutesStudied: sum((r) => r.minutesStudied) / runs.length,
      winShare: sessions ? sum((r) => r.sessionsEndingOnWin) / sessions : NaN,
    });
  }
  return stats.sort((a, b) =>
    [a.cell, a.policy, a.quit].join("\n") < [b.cell, b.policy, b.quit].join("\n") ? -1 : 1,
  );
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
      "| Student model and scenario | Pairs | Difference | 95% interval | Result | Minutes per day | First-answer accuracy |",
      "| --- | --- | --- | --- | --- | --- | --- |",
    );
    const realised = (k: string) => {
      const policies = cells.get(k)!;
      return realisedLabel(
        [...(policies.get(c.rule) ?? []), ...(policies.get(c.against) ?? [])].map(([, r]) => r),
      );
    };
    for (const [k, s] of [...stats].sort()) {
      lines.push(
        `| ${tableCell(k)} | ${s.n} | ${fmt(s.meanDifference)} | ${fmt(s.low)} to ${fmt(s.high)} | ${verdict(s)} | ${realised(k)} |`,
      );
    }
    for (const [key, count] of [...insufficient].sort()) {
      lines.push(
        `| ${tableCell(key)} | ${count} | – | – | insufficient pairs | ${realised(key)} |`,
      );
    }
    lines.push("");
  }

  const marking = markingErrorEffects(rows);
  if (marking.length > 0) {
    lines.push(
      "## Marking errors (paired difference in exam marks against error-free marking, 95% interval)",
      "",
      "| Cell without errors | Rule | Marking error | Mis-marked answers | Pairs | Difference | 95% interval | Result |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    for (const m of marking) {
      const result = m.n < 2 ? "insufficient pairs" : verdict(m);
      lines.push(
        `| ${[
          tableCell(m.cell),
          tableCell(m.policy),
          tableCell(m.markingError),
          Number.isFinite(m.misMarkedShare) ? `${fmt(100 * m.misMarkedShare, 1)}%` : "–",
          m.n,
          m.n < 2 ? "–" : fmt(m.meanDifference),
          m.n < 2 ? "–" : `${fmt(m.low)} to ${fmt(m.high)}`,
          result,
        ].join(" | ")} |`,
      );
    }
    lines.push("");
  }

  const batched = batchingEffects(rows);
  if (batched.length > 0) {
    lines.push(
      "## Batched selection (paired difference in exam marks against one question at a time, 95% interval)",
      "",
      "Both runs have the same study minutes each day; time spent waiting for a batch is part of them.",
      "",
      "| Cell | Rule | Batching | Runs | Minutes studied | Waiting minutes | Refills | Stale shown | Prepared never shown | Pairs | Difference | 95% interval | Result |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    const share = (x: number) => (Number.isFinite(x) ? `${fmt(100 * x, 1)}%` : "–");
    for (const b of batched) {
      const result = b.n < 2 ? "insufficient pairs" : verdict(b);
      lines.push(
        `| ${[
          tableCell(b.cell),
          tableCell(b.policy),
          tableCell(b.batching),
          b.runs,
          fmt(b.minutesStudied, 0),
          fmt(b.waitingMinutes, 1),
          fmt(b.refills, 1),
          share(b.staleShare),
          share(b.unshownShare),
          b.n,
          b.n < 2 ? "–" : fmt(b.meanDifference),
          b.n < 2 ? "–" : `${fmt(b.low)} to ${fmt(b.high)}`,
          result,
        ].join(" | ")} |`,
      );
    }
    lines.push("");
  }

  const quitting = quitEffects(rows);
  if (quitting.length > 0) {
    lines.push(
      "## Early quitting (paired difference in exam marks against no early quitting, 95% interval)",
      "",
      "A quit ends the session at once, with no end-on-win question. Compare rules, stop-rule and end-on-win settings across cells.",
      "",
      "| Cell | Rule | Quitting | Runs | Sessions ended early | Sessions ending on a win | Minutes studied | Pairs | Difference | 95% interval | Result |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    const share = (x: number) => (Number.isFinite(x) ? `${fmt(100 * x, 1)}%` : "–");
    for (const q of quitting) {
      const result = q.n < 2 ? "insufficient pairs" : verdict(q);
      lines.push(
        `| ${[
          tableCell(q.cell),
          tableCell(q.policy),
          tableCell(q.quit),
          q.runs,
          share(q.earlyQuitShare),
          share(q.winShare),
          fmt(q.minutesStudied, 0),
          q.n,
          q.n < 2 ? "–" : fmt(q.meanDifference),
          q.n < 2 ? "–" : `${fmt(q.low)} to ${fmt(q.high)}`,
          result,
        ].join(" | ")} |`,
      );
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
    "Minutes per day",
    "First-answer accuracy",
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
        realisedLabel(g),
      ].join(" | ")} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
