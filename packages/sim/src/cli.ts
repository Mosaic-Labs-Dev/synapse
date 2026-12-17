// Command line for the selector simulator (ADR-0055).
//
//   npm run sim -- run --map <review map .md> --papers <extraction report .md> \
//     [--students 20] [--days 3,21,90] [--models all] [--policies all] \
//     [--breaks fixed] [--stop-rule] [--sweep '{"lessonGain":1}'] [--sweep-name name] [--world evidence|run-001] \
//     [--marking-error '{"worded":{"falsePositive":0.1,"falseNegative":0.05}}'] \
//     [--seed 1] --out results.jsonl
//   npm run sim -- report results.jsonl [more.jsonl ...] > report.md
//
// Course files are read from wherever they are; they are never copied into the repo.

import { appendFileSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { loadTunables } from "@vanilla/core";
import { parsePapers, parseReviewMap } from "./course.js";
import { runCells, type Cell, type Row } from "./experiment.js";
import { POLICIES, type Policy } from "./policies.js";
import { renderReport } from "./report.js";
import { parseMarkingError, type BreakRule } from "./simulate.js";
import { STUDENT_MODELS, WORLDS, type StudentModel, type World } from "./students.js";

const TARGETS = [10, 20];

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  if (command === "report") {
    const rows = rest.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Row),
    );
    process.stdout.write(renderReport(rows, TARGETS));
    return;
  }
  if (command !== "run") throw new Error("Usage: sim run ... | sim report <files>");

  const { values } = parseArgs({
    args: rest,
    options: {
      map: { type: "string" },
      papers: { type: "string" },
      students: { type: "string", default: "20" },
      days: { type: "string", default: "3,21,90" },
      models: { type: "string", default: "all" },
      policies: { type: "string", default: "all" },
      breaks: { type: "string", default: "fixed" },
      "stop-rule": { type: "boolean", default: false },
      "end-on-win": { type: "boolean", default: false },
      sweep: { type: "string" },
      "sweep-name": { type: "string", default: "none" },
      seed: { type: "string", default: "1" },
      world: { type: "string", default: "evidence" },
      "marking-error": { type: "string" },
      out: { type: "string" },
    },
  });
  if (!values.map || !values.papers || !values.out) {
    throw new Error("--map, --papers and --out are required");
  }
  if (!(WORLDS as readonly string[]).includes(values.world)) {
    throw new Error(`--world must be one of ${WORLDS.join(", ")}`);
  }
  const markingError = values["marking-error"]
    ? parseMarkingError(values["marking-error"])
    : undefined;
  const map = parseReviewMap(readFileSync(values.map, "utf8"));
  const papers = parsePapers(readFileSync(values.papers, "utf8"), map.items);
  const models = (
    values.models === "all" ? STUDENT_MODELS : values.models.split(",")
  ) as StudentModel[];
  const policies = (values.policies === "all" ? POLICIES : values.policies.split(",")) as Policy[];
  const cells: Cell[] = [];
  for (const model of models) {
    for (const days of values.days.split(",").map(Number)) {
      for (const policy of policies) {
        cells.push({
          model,
          daysToExam: days,
          policy,
          breaks: values.breaks as BreakRule,
          followStopRule: values["stop-rule"],
          endOnWin: values["end-on-win"],
          sweepName: values["sweep-name"],
          ...(values.sweep ? { sweep: JSON.parse(values.sweep) } : {}),
          ...(markingError ? { markingError } : {}),
        });
      }
    }
  }
  const out = values.out;
  let done = 0;
  const total = cells.length * Number(values.students);
  runCells(
    {
      course: { ...map, papers },
      tunables: await loadTunables(),
      students: Number(values.students),
      seed: Number(values.seed),
      kappa: 1,
      targets: TARGETS,
      world: values.world as World,
    },
    cells,
    (row) => {
      appendFileSync(out, JSON.stringify(row) + "\n");
      done++;
      if (done % 10 === 0) process.stderr.write(`${done}/${total}\n`);
    },
  );
}

await main(process.argv.slice(2));
