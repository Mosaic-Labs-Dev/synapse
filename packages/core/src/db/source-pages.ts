// Text of each page of a learner's source files in the SQLite store (#707,
// ADR-0069). Lets the lesson review quote an item's cited pages after the
// original files are gone (ADR-0103). One learner's rows only (ADR-0006).
import type { DatabaseSync } from "node:sqlite";
import type { CitedPages } from "../questions/lesson-review.js";
import { utcNow, uuidv7 } from "./ids.js";

/** One uploaded file's page text, in page order from page 1. */
export interface SourceFilePages {
  fileName: string;
  /** Text of each page. A page with no text ("" or only spaces) is not stored. */
  pages: string[];
}

export class SourcePages {
  constructor(private readonly db: DatabaseSync) {}

  /**
   * Store a file's pages for the learner's course, replacing any text already
   * stored for the same pages. The file must already be one of the course's
   * source files. Returns the number of pages stored.
   */
  write(learnerId: string, { fileName, pages }: SourceFilePages, course?: string): number {
    // With several courses, the caller names the course the file belongs to.
    const file = this.db
      .prepare(
        "SELECT course_id FROM source_files WHERE learner_id = ? AND file_name = ? AND (? IS NULL OR course_id = ?)",
      )
      .all(learnerId, fileName, course ?? null, course ?? null) as { course_id: string }[];
    if (file.length !== 1) {
      throw new Error(`Expected one source file named ${fileName} for this learner`);
    }
    const courseId = file[0]!.course_id;
    const insert = this.db.prepare(
      `INSERT INTO source_page_texts (id, learner_id, course_id, file_name, page, text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (learner_id, course_id, file_name, page)
       DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`,
    );
    const now = utcNow();
    let stored = 0;
    pages.forEach((text, i) => {
      if (!/\S/.test(text)) return;
      insert.run(uuidv7(), learnerId, courseId, fileName, i + 1, text, now, now);
      stored++;
    });
    return stored;
  }

  /**
   * The stored text of the given pages of one of the learner's files, in page
   * order, ready to pass to the lesson review. Pages with no stored text are
   * left out, so the result may be shorter than the list asked for.
   */
  cited(learnerId: string, fileName: string, pages: readonly number[]): CitedPages {
    return this.db
      .prepare(
        `SELECT page, text FROM source_page_texts
         WHERE learner_id = ? AND file_name = ? AND page IN (SELECT value FROM json_each(?))
         ORDER BY page`,
      )
      .all(learnerId, fileName, JSON.stringify(pages))
      .map((row) => ({ page: Number(row.page), text: String(row.text) }));
  }
}
