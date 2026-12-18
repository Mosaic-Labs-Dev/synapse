// Saves a built course into the SQLite map store as well as its course file
// (ADR-0154, #417). The file stays the source the apps read until they move
// to the store; the copy lets them move without rebuilding any course.
import type { DatabaseSync } from "node:sqlite";
import { MapStore } from "../db/map-store.js";
import { TutorLog } from "../db/tutor-log.js";
import type { ExtractedCourse } from "../extraction/extract.js";

/** A `copy` callback for `initialCourse` that saves under the course's name for the local learner. */
export function courseCopy(db: () => DatabaseSync, name: string) {
  return async (course: ExtractedCourse): Promise<void> => {
    const database = db();
    await new MapStore(database, new TutorLog(database).localLearner(), name).save(course);
  };
}
