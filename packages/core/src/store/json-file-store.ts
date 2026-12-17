import { mkdir, readFile, rm, writeFile, rename, readdir } from "node:fs/promises";
import { join } from "node:path";
import { StudentData, type Store } from "./store.js";

/**
 * Keeps one JSON file per student in a folder. For local development and
 * playtesting; not for the remote server (#9).
 */
export class JsonFileStore implements Store {
  constructor(private readonly dir: string) {}

  async load(studentId: string): Promise<StudentData | null> {
    let text: string;
    try {
      text = await readFile(this.pathFor(studentId), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    return StudentData.parse(JSON.parse(text));
  }

  async paperShares(studentId: string): Promise<Record<string, number>[]> {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(this.pathFor(studentId), "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const papers = (raw as { extraction?: { papers?: unknown } })?.extraction?.papers;
    if (!Array.isArray(papers)) return [];
    return papers
      .map((p) => (p as { itemShares?: unknown })?.itemShares)
      .filter(
        (shares): shares is Record<string, number> =>
          typeof shares === "object" &&
          shares !== null &&
          Object.values(shares).every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0),
      );
  }

  async save(data: StudentData): Promise<void> {
    const valid = StudentData.parse(data);
    await mkdir(this.dir, { recursive: true });
    // Write to a temporary file first so a crash never leaves half a file.
    const path = this.pathFor(valid.learner.studentId);
    await writeFile(`${path}.tmp`, JSON.stringify(valid, null, 2));
    await rename(`${path}.tmp`, path);
  }

  async delete(studentId: string): Promise<void> {
    await rm(this.pathFor(studentId), { force: true });
  }

  async list(): Promise<string[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    return names
      .filter((n) => n.endsWith(".json"))
      .map((n) => n.slice(0, -".json".length))
      .filter((id) => /^[A-Za-z0-9_-]+$/.test(id))
      .sort();
  }

  private pathFor(studentId: string): string {
    // Student IDs become file names, so only allow safe characters.
    if (!/^[A-Za-z0-9_-]+$/.test(studentId)) {
      throw new Error(`Student ID "${studentId}" may only use letters, digits, _ and -`);
    }
    return join(this.dir, `${studentId}.json`);
  }
}
