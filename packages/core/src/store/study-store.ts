// One connection per local installation (ADR-0069, ADR-0082).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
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
  if (!dbPath) mkdirSync(dataDir, { recursive: true });
  const db = openDatabase(dbPath || join(dataDir, "synapse.db"));
  const tutorLog = new TutorLog(db);
  const learners = new LearnerStore(db);
  const attempts = new AttemptStore(db);

  // The legacy map and queue are read-only until #148. A JSON learner
  // must never become a fallback for a missing SQLite record (#149).
  async function load(studentId: string): Promise<StudentData | null> {
    const course = await loadLegacyCourse(dataDir, studentId);
    if (course) {
      console.warn(
        "Legacy file found. Only map and queue are read. Keep the file for learner import (#149).",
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
