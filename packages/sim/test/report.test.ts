import { describe, expect, it } from "vitest";
import { cellKey, paired, renderReport, type ReportRow } from "../src/report.js";

function sweep(sweepName: string, marks: number): ReportRow[] {
  return [0, 1].flatMap((student) =>
    (["full-v1", "random"] as const).map((policy) => ({
      model: "matched" as const,
      daysToExam: 21,
      breaks: "fixed" as const,
      followStopRule: false,
      sweepName,
      student,
      heldOutPaper: `paper-${student}`,
      policy,
      examMarks: policy === "random" ? 10 : marks,
      marksAfter30Days: 0,
      minutesStudied: 0,
      minutesToTarget: [],
      sessions: 0,
      sessionsEndingOnWin: 0,
      questions: 0,
      lessons: 0,
      reviews: 0,
      meanHops: 0,
      breaksTaken: 0,
      stopsSuggested: 0,
      calibrationError: 0,
    })),
  );
}

describe("paired policy comparisons", () => {
  it("reports both sweeps and the same verdicts in either input order", () => {
    const first = sweep("first", 12);
    const second = sweep("second", 8);
    const rows = [...first, ...second];
    const stats = paired(rows, "full-v1", "random");
    expect(stats.size).toBe(2);
    expect(stats.get(cellKey(first[0]!))).toEqual({ n: 2, meanDifference: 2, low: 2, high: 2 });
    expect(stats.get(cellKey(second[0]!))).toEqual({ n: 2, meanDifference: -2, low: -2, high: -2 });
    expect(paired(rows.toReversed(), "full-v1", "random")).toEqual(stats);
    const report = renderReport(rows, []);
    expect(renderReport(rows.toReversed(), [])).toBe(report);
    expect(report).toContain("does not pass (better in 1 of 2 cells, worse in 1)");
    expect(report).toContain("| 2 | 2.00 | 2.00 to 2.00 | better |");
    expect(report).toContain("| 2 | -2.00 | -2.00 to -2.00 | worse |");
  });

  it("keeps the existing interval when different students take different papers", () => {
    const rows = sweep("none", 12);
    rows[2]!.examMarks = 14;
    const stats = paired(rows, "full-v1", "random");
    expect(stats.size).toBe(1);
    const result = stats.get(cellKey(rows[0]!))!;
    expect(result).toMatchObject({ n: 2, meanDifference: 3 });
    expect(result.low).toBeCloseTo(1.04);
    expect(result.high).toBeCloseTo(4.96);
    expect(renderReport(rows, [])).toContain("PASSES (better in 1 of 1 cells");
  });

  it.each([
    { daysToExam: 3 },
    { sweepName: "other" },
    { breaks: "none" as const },
    { followStopRule: true },
    { world: "evidence" as const },
    { endOnWin: false },
    { heldOutPaper: "mismatch" },
  ])("does not pair disjoint policies when changing %j", (change) => {
    const rows = sweep("base", 12).map((row) =>
      row.policy === "random" ? { ...row, ...change } : row,
    );
    expect(paired(rows, "full-v1", "random").size).toBe(0);
    const report = renderReport(rows, []);
    expect(report).toContain("ADR-0051 beats random: incomplete");
    expect(report).not.toContain("PASSES");
    expect(report).toContain("| 0 | – | – | insufficient pairs |");
  });

  it("counts only matches when a paper is missing or differs for one student", () => {
    const rows = sweep("base", 12);
    const more = rows.map((row) => ({ ...row, student: row.student + 2 }));
    more[0]!.heldOutPaper = "another paper";
    more[2]!.heldOutPaper = "";
    more[3]!.heldOutPaper = "";
    const stats = paired([...rows, ...more], "full-v1", "random");
    expect(stats.get(cellKey(rows[0]!))?.n).toBe(2);
  });

  it("distinguishes known worlds and settings from unrecorded conditions in both tables", () => {
    const legacy = sweep("none", 12);
    const rows = [
      ...legacy,
      ...legacy.map((row) => ({ ...row, world: "evidence" as const, endOnWin: false })),
      ...legacy.map((row) => ({ ...row, world: "evidence" as const, endOnWin: true })),
      ...legacy.map((row) => ({ ...row, world: "run-001" as const, endOnWin: true })),
    ];
    expect(paired(rows, "full-v1", "random").size).toBe(4);
    const report = renderReport(rows, []);
    expect(report).toContain("world unrecorded");
    expect(report).toContain("world evidence");
    expect(report).toContain("end on win false");
    expect(report).toContain("end on win true");
    expect(report.split("## Every rule, per cell")[1]!.match(/^\| matched/gm)).toHaveLength(8);
  });

  it("shows a lone pair without issuing a pass based on the other sweep", () => {
    const rows = [...sweep("first", 12), ...sweep("second", 12).slice(0, 3)];
    expect(paired(rows, "full-v1", "random").size).toBe(1);
    const report = renderReport(rows, []);
    expect(report).toContain(
      "incomplete (better in 1 of 2 cells, worse in 0, insufficient pairs in 1)",
    );
    expect(report).toContain("| 1 | – | – | insufficient pairs |");
    expect(report).not.toContain("PASSES");
  });

  it.each([
    { marks: 8, counts: "worse in 1" },
    { marks: 10, counts: "worse in 0, tied in 1" },
  ])(
    "keeps a non-passing result visible alongside a lone pair ($marks marks)",
    ({ marks, counts }) => {
      const rows = [...sweep("first", marks), ...sweep("second", 12).slice(0, 3)];
      const report = renderReport(rows, []);
      expect(report).toContain(
        `does not pass (better in 0 of 2 cells, ${counts}, insufficient pairs in 1)`,
      );
      expect(report).toContain("| 1 | – | – | insufficient pairs |");
    },
  );

  it("counts scenarios containing either policy and ignores those containing neither", () => {
    const rows = [
      ...sweep("both", 12),
      ...sweep("rule only", 12).filter((row) => row.policy === "full-v1"),
      ...sweep("baseline only", 10).filter((row) => row.policy === "random"),
      { ...sweep("other", 12)[0]!, policy: "fsrs-due" as const },
    ];
    expect(renderReport(rows, [])).toContain(
      "ADR-0051 beats random: incomplete (better in 1 of 3 cells, worse in 0, insufficient pairs in 2)",
    );
  });

  it("rejects duplicated observations even with conflicting marks", () => {
    const rows = sweep("none", 12);
    expect(() => paired([...rows, rows[1]!], "full-v1", "random")).toThrow(/duplicate/i);
    expect(() => renderReport([...rows, { ...rows[0]!, examMarks: 0 }], [])).toThrow(/duplicate/i);
  });

  it("keeps a sweep containing Markdown separators in one cell of both tables", () => {
    const report = renderReport(sweep("one | two\nthree", 12), []);
    const tables = report.split("\n\n").filter((block) => block.startsWith("|"));
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      const widths = table
        .trimEnd()
        .split("\n")
        .map((line) => line.split(/(?<!\\)\|/).length);
      expect(new Set(widths).size).toBe(1);
      expect(table).toContain("three");
    }
  });
});
