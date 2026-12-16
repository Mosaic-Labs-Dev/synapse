import { mkdir, readFile, rm, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { StudentData, type Store } from "./store.js";

const LegacyCourse = StudentData.pick({ map: true, queue: true });

function pathFor(dir: string, studentId: string): string {
  // Student IDs become file names, so only allow safe characters.
  if (!/^[A-Za-z0-9_-]+$/.test(studentId)) {
    throw new Error(`Student ID "${studentId}" may only use letters, digits, _ and -`);
  }
  return join(dir, `${studentId}.json`);
}

async function readLegacyFile(dir: string, studentId: string): Promise<string | null> {
  try {
    return await readFile(pathFor(dir, studentId), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** Ignore any stale learner fields while reading the map and queue (#148). */
export async function loadLegacyCourse(dir: string, studentId: string) {
  const text = await readLegacyFile(dir, studentId);
  return text === null ? null : LegacyCourse.parse(JSON.parse(text));
}

/** Original file format, retained for legacy records and tests (#149). */
export class JsonFileStore implements Store {
  constructor(private readonly dir: string) {}

  async load(studentId: string): Promise<StudentData | null> {
    const text = await readLegacyFile(this.dir, studentId);
    return text === null ? null : StudentData.parse(JSON.parse(text));
  }

  async save(data: StudentData): Promise<void> {
    const valid = StudentData.parse(data);
    await mkdir(this.dir, { recursive: true });
    // Write to a temporary file first so a crash never leaves half a file.
    const path = pathFor(this.dir, valid.learner.studentId);
    await writeFile(`${path}.tmp`, JSON.stringify(valid, null, 2));
    await rename(`${path}.tmp`, path);
  }

  async delete(studentId: string): Promise<void> {
    await rm(pathFor(this.dir, studentId), { force: true });
  }
}
