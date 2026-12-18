// The data store: everything we keep about one student (ADR-0006: per student only).

import { z } from "zod";
import { emptyLearnerRecord, LearnerRecord } from "../learner/types.js";
import { CourseMap, emptyMap } from "../map/types.js";
import { QuestionQueue } from "../queue/types.js";
import type { StretchPartRecord } from "./course-review.js";

/** Everything stored for one student. */
export const StudentData = z.object({
  map: CourseMap,
  learner: LearnerRecord,
  queue: QuestionQueue,
});
export type StudentData = z.infer<typeof StudentData>;

export function emptyStudentData(studentId: string): StudentData {
  return { map: emptyMap(), learner: emptyLearnerRecord(studentId), queue: [] };
}

/**
 * Where student data lives. Front ends pick an implementation:
 * MemoryStore for tests, JsonFileStore for local development.
 * Storage for the remote server is #9.
 */
export interface Store {
  /** Returns the student's data, or null if we have none. */
  load(studentId: string): Promise<StudentData | null>;
  save(data: StudentData): Promise<void>;
  /** Removes everything we hold about the student (the deletion path, ADR-0007). */
  delete(studentId: string): Promise<void>;
  /**
   * Each tagged past paper's item shares (C36) saved with the course, if the
   * store keeps extraction evidence. Used for exam weights (ADR-0059).
   */
  paperShares?(studentId: string): Promise<Record<string, number>[]>;
  /**
   * Off-syllabus past-paper parts that may be offered as stretch questions
   * (ADR-0157), if the store keeps extraction evidence.
   */
  stretchParts?(studentId: string): Promise<StretchPartRecord[]>;
  /** The IDs of every saved record, sorted, if the store can list them. */
  list?(): Promise<string[]>;
}

/** Loads the student's data, or starts them with an empty record. */
export async function loadOrCreate(store: Store, studentId: string): Promise<StudentData> {
  return (await store.load(studentId)) ?? emptyStudentData(studentId);
}
