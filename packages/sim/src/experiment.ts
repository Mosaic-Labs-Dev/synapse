// Runs a grid of students × rules and collects results (ADR-0055).

import {
  focusSettingsFromTunables,
  settingsFromTunables,
  studyTimeFromTunables,
  type SelectorSettings,
  type Tunables,
} from "@synapse/core";
import { courseItems, dirichletMarks, paperMarks, type Course } from "./course.js";
import type { Policy } from "./policies.js";
import { mixSeed, normal, seeded } from "./random.js";
import { runStudent, type BreakRule, type RunResult } from "./simulate.js";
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
  heldOutPaper: string;
  world: World;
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
  /**
   * Format multipliers the selector believes (B22, B23), when they differ from
   * the true world's (#370). Formats left out keep the tunables' value.
   */
  selectorMultipliers?: {
    question?: Partial<SelectorSettings["questionGainMultiplier"]>;
    lesson?: Partial<SelectorSettings["lessonGainMultiplier"]>;
  };
}

/** Runs every cell for `students` students each. Students are shared across cells. */
export function runCells(
  config: ExperimentConfig,
  cells: readonly Cell[],
  onRow?: (row: Row) => void,
): Row[] {
  const { course, tunables } = config;
  const settings = settingsFromTunables(tunables);
  // The true world keeps `settings`; only the selector's beliefs change.
  const selectorSettings: SelectorSettings = {
    ...settings,
    questionGainMultiplier: {
      ...settings.questionGainMultiplier,
      ...config.selectorMultipliers?.question,
    },
    lessonGainMultiplier: {
      ...settings.lessonGainMultiplier,
      ...config.selectorMultipliers?.lesson,
    },
  };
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
        settings: selectorSettings,
        focus,
        forecast,
        startingUncertainty: tunables.number("B1"),
        seed: studentSeed,
        targets: config.targets,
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
        heldOutPaper: heldOut.name,
        world,
      };
      rows.push(row);
      onRow?.(row);
    }
  }
  return rows;
}
