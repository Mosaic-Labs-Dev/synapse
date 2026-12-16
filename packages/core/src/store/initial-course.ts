import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, lstat, mkdir, open, unlink } from "node:fs/promises";
import { join } from "node:path";
import { CourseInputError, type ExtractedCourse } from "../extraction/extract.js";
import { PaperStyle } from "../extraction/past-papers.js";
import { emptyStudentData, StudentData } from "./store.js";

// Only aggregate form categories reach guided practice. Keep the original
// parts and provenance in the separate, local extraction record (ADR-0085).
function attachStyles(
  items: StudentData["map"]["items"],
  { files, papers }: Pick<ExtractedCourse, "files" | "papers">,
) {
  const observed = new Map<string, Set<string>>();
  for (const paper of papers) {
    const source = files.find((file) => file.fileName === paper.fileName);
    if (
      source?.kind !== "past-paper" ||
      source.year !== paper.year ||
      ("reserved" in source && source.reserved !== false) ||
      ("reserved" in paper && paper.reserved !== false)
    )
      continue;
    // Part labels repeat between papers. Match only inside this paper,
    // and never generalise a style to secondary items or the entire topic.
    for (const [i, part] of paper.parts.entries()) {
      const tags = paper.tags[i];
      if (tags?.partId !== part.id || !Array.isArray(part.style)) continue;
      for (const id of tags.primary) {
        const cues = observed.get(id) ?? new Set<string>();
        for (const cue of part.style) cues.add(cue);
        observed.set(id, cues);
      }
    }
  }
  for (const item of items) {
    // Rebuild from checked paper tags even on a resumed extraction. Canonical
    // order also discards any unrecognised values in a stale checkpoint.
    const cues = observed.get(item.id);
    const style = PaperStyle.options.filter((cue) => cues?.has(cue));
    if (style.length) item.paperStyle = style;
    else delete item.paperStyle;
  }
}

/** First local development upload only. Existing course and learner files
 * are read-only. SQLite map storage is #148. See ADR-0085. */
export function initialCourse(dir: string, studentId: string) {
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
    async save({ map, ...extraction }: ExtractedCourse, profile?: string) {
      const data = StudentData.parse({ ...emptyStudentData(studentId), map, profile });
      attachStyles(data.map.items, extraction);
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
    },
  };
}
