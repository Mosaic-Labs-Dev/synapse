import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, lstat, mkdir, open, unlink } from "node:fs/promises";
import { join } from "node:path";
import { CourseInputError, type ExtractedCourse } from "../extraction/extract.js";
import { emptyStudentData, StudentData } from "./store.js";

/** First local development upload only. Existing course and learner files
 * are read-only. See ADR-0085. The course file stays the source the apps read;
 * `copy`, when given, also saves the course into the SQLite map store after the
 * file is written (ADR-0154). A failed copy is reported and never undoes the file. */
export function initialCourse(
  dir: string,
  studentId: string,
  copy?: (course: ExtractedCourse) => Promise<void>,
) {
  if (!/^[A-Za-z0-9_-]+$/.test(studentId)) throw new Error("Invalid student ID");
  const path = join(dir, studentId + ".json");
  const exists = new CourseInputError("A local record already exists. No course was replaced.");
  return {
    async checkAvailable() {
      try {
        await lstat(path);
        throw exists;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    },
    // Page text is kept only in the SQLite store (#707), not in this file.
    async save({ map, sourcePages: _pages, ...extraction }: ExtractedCourse) {
      const data = StudentData.parse({ ...emptyStudentData(studentId), map });
      const temp = join(dir, randomUUID() + ".tmp");
      await mkdir(dir, { recursive: true });
      const handle = await open(temp, "wx", constants.S_IRUSR | constants.S_IWUSR);
      try {
        try {
          await handle.writeFile(JSON.stringify({ ...data, extraction }));
        } finally {
          await handle.close();
        }
        // A hard link atomically publishes the fully written file, or fails
        // if another process already created the destination.
        await link(temp, path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") throw exists;
        throw error;
      } finally {
        await unlink(temp);
      }
      if (!copy) return;
      try {
        await copy({ map, sourcePages: _pages, ...extraction });
      } catch (error) {
        console.warn("The course was saved, but its database copy was not.", error);
      }
    },
  };
}
