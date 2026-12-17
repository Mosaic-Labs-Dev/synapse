// Runs a grid of students × rules and collects results (ADR-0055).

import {
  focusSettingsFromTunables,
  settingsFromTunables,
  studyTimeFromTunables,
  type Tunables,
} from "@synapse/core";
import type { Batching } from "./batching.js";
import type { QuitModel } from "./quitting.js";
import { courseItems, dirichletMarks, paperMarks, type Course } from "./course.js";
import type { Policy } from "./policies.js";
import { mixSeed, normal, seeded } from "./random.js";
import { runStudent, type BreakRule, type MarkingError, type RunResult } from "./simulate.js";
import {
  EVIDENCE,
  makeStudent,
  STUDENT_MODELS,
  type StudentModel,
  type Sweep,
  type World,
} from "./students.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface Cell {
  model: StudentModel;
  daysToExam: number;
  policy: Policy;
  breaks: BreakRule;
  followStopRule: boolean;
  endOnWin?: boolean;
  sweepName: string;
  sweep?: Sweep;
  /** Model marking errors (#178); left out means marks are always right. */
  markingError?: MarkingError;
  /** Batched selection (#469); left out means one question at a time. */
  batching?: Batching;
  /** Early quitting (#572); left out means nobody quits early. */
  quit?: QuitModel;
}

export interface Row extends RunResult {
  model: StudentModel;
  daysToExam: number;
  policy: Policy;
  breaks: BreakRule;
  followStopRule: boolean;
  endOnWin: boolean;
  sweepName: string;
  student: number;
  seed?: number;
  heldOutPaper: string;
  world: World;
  /** The marking error rates of the run, or null for none. */
  markingError: MarkingError | null;
  /** The batching inputs of the run, or null for one question at a time. */
  batching: Batching | null;
  /** The quit model of the run, or null for no early quitting. */
  quit: QuitModel | null;
}

export interface ExperimentConfig {
  course: Course;
  tunables: Tunables;
  students: number;
  seed: number;
  /** C37 sensitivity study. Only full-v1 uses this value for hypothetical reviews. */
  v1Retention?: number;
  /** Prior weight of the even syllabus prior, in papers (B11). */
  kappa: number;
  targets: readonly number[];
  /** True-world values: "evidence" (default) or "run-001" guesses. */
  world?: World;
}

/** Runs every cell for `students` students each. Students are shared across cells. */
export function runCells(
  config: ExperimentConfig,
  cells: readonly Cell[],
  onRow?: (row: Row) => void,
): Row[] {
  const { course, tunables } = config;
  const settings = settingsFromTunables(tunables);
  const focus = focusSettingsFromTunables(tunables);
  const forecast = studyTimeFromTunables(tunables);
  const ids = course.items.map((i) => i.id);

  // Draw one difficulty and one estimate per map item, shared across students.
  // Both noise SDs are scenario assumptions (C41). Question-level error (C4)
  // remains unverified.
  const world = config.world ?? "evidence";
  const difficultyNoise = world === "evidence" ? EVIDENCE.difficultyNoise : 0.5;
  const courseRandom = seeded(mixSeed(config.seed, 99));
  const trueDifficulty = new Map(ids.map((id) => [id, normal(courseRandom, 0, 1)]));
  const estimatedDifficulty = new Map(
    ids.map((id) => [id, trueDifficulty.get(id)! + normal(courseRandom, 0, difficultyNoise)]),
  );

  const rows: Row[] = [];
  for (let k = 0; k < config.students; k++) {
    // Hold one real paper out as this student's exam; weights come from the rest.
    const heldOut = course.papers[k % course.papers.length]!;
    const others = course.papers.filter((p) => p !== heldOut);
    const believedMarks = dirichletMarks(ids, others, config.kappa, 100);
    const examMarks = paperMarks(heldOut, 100);
    const mapItems = courseItems(course.items, course.links, believedMarks, estimatedDifficulty);

    for (const cell of cells) {
      const examDate = new Date(Date.UTC(2027, 4, 15));
      const start = new Date(examDate.getTime() - cell.daysToExam * MS_PER_DAY);
      const studentSeed = mixSeed(config.seed, STUDENT_MODELS.indexOf(cell.model), k);
      const student = makeStudent({
        model: cell.model,
        mapItems,
        links: course.links,
        difficulty: trueDifficulty,
        defaults: settings,
        focusDefaults: focus,
        start,
        random: seeded(studentSeed),
        world,
        ...(cell.sweep ? { sweep: cell.sweep } : {}),
      });
      const result = runStudent(student, {
        policy: cell.policy,
        v1Retention: config.v1Retention,
        breaks: cell.breaks,
        followStopRule: cell.followStopRule,
        endOnWin: cell.endOnWin ?? false,
        start,
        examDate,
        mapItems,
        examMarks,
        settings,
        focus,
        forecast,
        startingUncertainty: tunables.number("B1"),
        seed: studentSeed,
        targets: config.targets,
        ...(cell.markingError ? { markingError: cell.markingError } : {}),
        ...(cell.batching ? { batching: cell.batching } : {}),
        ...(cell.quit ? { quit: cell.quit } : {}),
      });
      const row: Row = {
        ...result,
        model: cell.model,
        daysToExam: cell.daysToExam,
        policy: cell.policy,
        breaks: cell.breaks,
        followStopRule: cell.followStopRule,
        endOnWin: cell.endOnWin ?? false,
        sweepName:
          config.v1Retention === undefined
            ? cell.sweepName
            : JSON.stringify([cell.sweepName, "v1Retention", config.v1Retention]),
        student: k,
        seed: config.seed,
        heldOutPaper: heldOut.name,
        world,
        markingError: cell.markingError ?? null,
        batching: cell.batching ?? null,
        quit: cell.quit ?? null,
      };
      rows.push(row);
      onRow?.(row);
    }
  }
  return rows;
}
