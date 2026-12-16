// One connection per local installation (ADR-0069, ADR-0082).
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { AttemptStore } from "../db/attempt-store.js";
import { openDatabase } from "../db/database.js";
import { LearnerStore } from "../db/learner-store.js";
import { TutorLog } from "../db/tutor-log.js";
import { emptyLearnerRecord } from "../learner/types.js";
import { emptyMap } from "../map/types.js";
import { loadLegacyCourse } from "./json-file-store.js";
import type { StudentData } from "./store.js";

export function openStudyStore(options: {
  dataDir: string;
  dbPath?: string;
  /** Existing status route/tool alias for the installation's learner. */
  localStudentId: string;
}) {
  const { dataDir, dbPath, localStudentId } = options;
  const path = dbPath || join(dataDir, "synapse.db");
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = openDatabase(path);
  const tutorLog = new TutorLog(db);
  // Resolve the installation alias before either transport starts. Otherwise
  // MCP turns an identity failure into an opaque error on every request.
  try {
    tutorLog.localLearner();
  } catch (error) {
    db.close();
    console.error(
      "Cannot select the local learner. If this file contains multiple learners, keep it intact. " +
        "Set SYNAPSE_DB_PATH to a verified single-learner database and restart.",
    );
    throw error;
  }
  const learners = new LearnerStore(db);
  const attempts = new AttemptStore(db);
  let warnedAboutCourseFile = false;

  // Status reads the JSON map and queue during the transition (#417, #61).
  // A JSON learner must never stand in for a missing SQLite record (#149).
  async function load(studentId: string): Promise<StudentData | null> {
    const course = await loadLegacyCourse(dataDir, studentId);
    if (course && !warnedAboutCourseFile) {
      warnedAboutCourseFile = true;
      console.warn(
        "Reading the map and queue from JSON. Keep this file. " +
          "If it contains prior learner data, that data needs a separate import (#149).",
      );
    }
    const id = studentId === localStudentId ? tutorLog.localLearner() : studentId;
    const learner = learners.read(id);
    if (!learner && !course) return null;
    return {
      learner: learner ?? emptyLearnerRecord(id),
      map: course?.map ?? emptyMap(),
      queue: course?.queue ?? [],
    };
  }

  return { load, learners, attempts, tutorLog, close: () => db.close() };
}
