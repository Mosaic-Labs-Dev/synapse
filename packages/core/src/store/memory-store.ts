import { StudentData, type Store } from "./store.js";

/** Keeps data in memory. For tests; everything is lost when the process ends. */
export class MemoryStore implements Store {
  private readonly students = new Map<string, StudentData>();

  async load(studentId: string): Promise<StudentData | null> {
    const data = this.students.get(studentId);
    // Hand out a copy so callers can't change stored data without saving.
    return data ? structuredClone(data) : null;
  }

  async save(data: StudentData): Promise<void> {
    this.students.set(data.learner.studentId, structuredClone(StudentData.parse(data)));
  }

  async delete(studentId: string): Promise<void> {
    this.students.delete(studentId);
  }

  async list(): Promise<string[]> {
    return [...this.students.keys()].sort();
  }
}
