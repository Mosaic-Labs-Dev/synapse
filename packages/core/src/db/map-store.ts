import type { DatabaseSync } from "node:sqlite";
import type { ExtractedCourse } from "../extraction/extract.js";
import { itemSharesFrom, type PaperResult, type PartTags } from "../extraction/past-papers.js";
import { CourseMap } from "../map/types.js";
import { checkedMapData, type MapData } from "./map-data.js";
import { utcNow, uuidv7 } from "./ids.js";
import { SourcePages } from "./source-pages.js";
import { writeMap } from "./write-map.js";

/** The student's choice for a past paper (ADR-0044). */
export type PaperReservation = "timed" | "practice";

export type StoredPaperPart = {
  id: string;
  question: string;
  label: string;
  /** The short ask written at extraction. */
  text: string;
  share: number;
  /** Marks printed on the part, or null. */
  marks: number | null;
  /** The part's own wording from the paper, or null when it wasn't found exactly. */
  fullText: string | null;
};

/** An off-syllabus past-paper part that may be offered as a stretch question. */
export type StoredStretchPart = {
  fileName: string;
  partId: string;
  /** The part's own wording. */
  text: string;
  tier: "A" | "B";
  /** The topics the part builds on: its secondary items. */
  prerequisiteItemIds: string[];
};

export type StoredPaper = {
  fileName: string;
  year: number | null;
  /** Null until the student chooses; such a paper is withheld like a saved one. */
  reservation: PaperReservation | null;
  parts: StoredPaperPart[];
};

// Earlier stage-by-stage callers supplied MapData without a coverage check.
type MapPublication = MapData & Partial<Pick<ExtractedCourse, "uncoveredSections" | "sourcePages">>;
type UncoveredSection = ExtractedCourse["uncoveredSections"][number];

function isSection(value: unknown): value is UncoveredSection {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.fileName === "string" &&
    typeof s.title === "string" &&
    Number.isInteger(s.firstPage) &&
    Number.isInteger(s.lastPage)
  );
}

/** Each operation reads a single learner's course under one snapshot.
 * The unique initial_course index also arbitrates concurrent uploads. */
export class MapStore {
  /** `name` picks one of the learner's courses; the empty name is the default course (ADR-0154). */
  constructor(
    private readonly db: DatabaseSync,
    private readonly learnerId: string,
    private readonly name = "",
  ) {}

  /** Pass this directly as extraction's save callback. No legacy imports. */
  readonly save = async (course: MapPublication): Promise<void> => {
    // A5 gaps are kept and flagged for review (ADR-0153, #436), not refused.
    const supplied = "uncoveredSections" in course;
    const gaps = supplied ? course.uncoveredSections : [];
    if (!Array.isArray(gaps) || !gaps.every(isSection)) {
      throw new Error("Expected uncoveredSections to list each gap's file, heading and pages.");
    }
    const data = checkedMapData(course);
    checkPublication(data.map, supplied);
    const lectures = new Set(data.files.map((f) => f.fileName));
    const unknown = gaps.find((g) => !lectures.has(g.fileName));
    if (unknown)
      throw new Error(`uncoveredSections names a file not in the course: ${unknown.fileName}`);
    const pages = course.sourcePages ?? [];
    this.transaction(() => {
      const courseId = writeMap(this.db, this.learnerId, data, this.name);
      if (supplied) this.writeGaps(courseId, gaps);
      // Page text for the lesson review (#707), in the same savepoint as the map.
      const store = new SourcePages(this.db);
      for (const file of pages) store.write(this.learnerId, file, courseId);
    });
  };

  /**
   * Lecture sections that produced no items, in extraction order (ADR-0153).
   * Null when there is no course, or the course was saved without a coverage
   * check, so its gaps are unknown.
   */
  uncoveredSections(): UncoveredSection[] | null {
    return this.transaction(() => {
      const course = this.db
        .prepare(
          "SELECT id, coverage_checked AS checked FROM courses WHERE learner_id = ? AND name = ?",
        )
        .get(this.learnerId, this.name) as { id: string; checked: number } | undefined;
      if (!course?.checked) return null;
      return this.db
        .prepare(
          `SELECT file_name AS fileName, title, first_page AS firstPage, last_page AS lastPage
           FROM uncovered_sections WHERE learner_id = ? AND course_id = ? ORDER BY position`,
        )
        .all(this.learnerId, course.id)
        .map((row) => ({ ...row }) as UncoveredSection);
    });
  }

  private writeGaps(course: string, gaps: readonly UncoveredSection[]): void {
    this.db
      .prepare("UPDATE courses SET coverage_checked = 1 WHERE learner_id = ? AND id = ?")
      .run(this.learnerId, course);
    const insert = this.db.prepare(
      `INSERT INTO uncovered_sections
       (id, learner_id, course_id, position, file_name, title, first_page, last_page, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const now = utcNow();
    gaps.forEach((g, i) =>
      insert.run(
        uuidv7(),
        this.learnerId,
        course,
        i,
        g.fileName,
        g.title,
        g.firstPage,
        g.lastPage,
        now,
        now,
      ),
    );
  }

  /** Selector reads do not load paper text or extraction diagnostics. */
  readMap(): CourseMap | null {
    return this.transaction(() => {
      const course = this.course();
      return course ? this.graph(course.id) : null;
    });
  }

  read(): MapData | null {
    return this.transaction(() => {
      const course = this.course();
      if (!course) return null;
      const rows = this.reader(course.id);
      const files = rows<MapData["files"][number] & { reserved?: number | null }>(
        "file_name AS fileName, kind, number, year, timed_reserved AS reserved",
        "source_files",
      ).map(({ reserved, ...file }) =>
        // A choice not made yet stays absent, as it was supplied.
        reserved === null || reserved === undefined
          ? file
          : { ...file, reservation: reserved ? ("timed" as const) : ("practice" as const) },
      );
      const topics = rows<{ lectures: string }>(
        "topic_key AS id, title, summary, lectures",
        "topics",
      ).map((t) => ({ ...t, lectures: JSON.parse(t.lectures) }));
      const merges = rows<{ merged: string }>(
        "merged_key AS mergedId, survivor_key AS survivorId, pass, reason, original_item AS merged",
        "item_merges",
      ).map((m) => ({ ...m, merged: JSON.parse(m.merged) }));
      const linkLog = rows<{ message: string }>("message", "link_checks").map((r) => r.message);
      return checkedMapData({
        files,
        syllabus: { ...course, topics },
        map: this.graph(course.id),
        merges,
        linkLog,
        papers: this.papers(course.id, files),
      });
    });
  }

  /**
   * Record the student's choice for one past paper (ADR-0044): "timed" saves it
   * for timed conditions, "practice" allows direct practice, null clears the
   * choice. Only the student makes this choice; nothing else calls it.
   */
  setPaperReservation(fileName: string, choice: PaperReservation | null): void {
    if (choice !== null && choice !== "timed" && choice !== "practice") {
      throw new Error("Expected timed, practice or null");
    }
    this.transaction(() => {
      const course = this.course();
      if (!course) throw new Error("No course for this learner");
      const result = this.db
        .prepare(
          `UPDATE source_files SET timed_reserved = ?, updated_at = ?
           WHERE learner_id = ? AND course_id = ? AND file_name = ? AND kind = 'past-paper'`,
        )
        .run(
          choice === null ? null : Number(choice === "timed"),
          utcNow(),
          this.learnerId,
          course.id,
          fileName,
        );
      if (result.changes !== 1) throw new Error("No past paper with this file name");
    });
  }

  /** Every past paper's parts, with its full wording, printed marks and the student's choice. */
  paperParts(): StoredPaper[] {
    return this.transaction(() => {
      const course = this.course();
      if (!course) return [];
      const files = this.reader(course.id)<{
        fileName: string;
        year: number | null;
        reserved: number | null;
      }>("file_name AS fileName, year, timed_reserved AS reserved", "source_files");
      const choices = new Map(files.map((f) => [f.fileName, f.reserved]));
      const parts = this.reader(course.id)<StoredPaperPart & { fileName: string }>(
        `file_name AS fileName, part_key AS id, question, label, body AS text, share,
         printed_marks AS marks, full_text AS fullText`,
        "paper_parts",
        "file_name, position",
      );
      const papers = this.reader(course.id)<{ fileName: string }>(
        "file_name AS fileName",
        "papers",
      );
      return papers.map(({ fileName }) => {
        const reserved = choices.get(fileName) ?? null;
        return {
          fileName,
          year: files.find((f) => f.fileName === fileName)?.year ?? null,
          reservation: reserved === null ? null : reserved ? "timed" : "practice",
          parts: parts
            .filter((p) => p.fileName === fileName)
            .map(({ fileName: _, ...part }) => part),
        };
      });
    });
  }

  /**
   * Past-paper parts that match no topic and may be asked as stretch practice
   * (ADR-0152, ADR-0157): the paper's choice is "allow direct practice", the
   * part's own wording was kept, and it has no primary item. Each carries its
   * source tier and the topics it builds on (its secondary items).
   */
  stretchParts(): StoredStretchPart[] {
    return this.transaction(() => {
      const course = this.course();
      if (!course) return [];
      const rows = this.reader(course.id);
      const open = new Set(
        (
          this.db
            .prepare(
              `SELECT file_name AS fileName FROM source_files
               WHERE learner_id = ? AND course_id = ? AND kind = 'past-paper' AND timed_reserved = 0`,
            )
            .all(this.learnerId, course.id) as { fileName: string }[]
        ).map((f) => f.fileName),
      );
      const links = rows<{ file: string; part: string; item: string; primary: number }>(
        "file_name AS file, part_key AS part, item_key AS item, is_primary AS [primary]",
        "paper_part_items",
        "file_name, part_key, is_primary, position",
      );
      return rows<{ fileName: string; id: string; fullText: string | null; tier: string }>(
        "file_name AS fileName, part_key AS id, full_text AS fullText, source_tier AS tier",
        "paper_parts",
        "file_name, position",
      ).flatMap((part) => {
        const own = links.filter((l) => l.file === part.fileName && l.part === part.id);
        if (!open.has(part.fileName) || !part.fullText?.trim() || own.some((l) => l.primary))
          return [];
        return [
          {
            fileName: part.fileName,
            partId: part.id,
            text: part.fullText,
            tier: part.tier as "A" | "B",
            prerequisiteItemIds: own.map((l) => l.item),
          },
        ];
      });
    });
  }

  /**
   * Parts that must not be shown or used as style examples: those of papers
   * saved for timed conditions and of papers with no choice yet (ADR-0044
   * withholds unresolved papers). Only "practice" papers are left out.
   */
  reservedPaperParts(): (StoredPaperPart & { fileName: string })[] {
    return this.paperParts()
      .filter((paper) => paper.reservation !== "practice")
      .flatMap((paper) => paper.parts.map((part) => ({ fileName: paper.fileName, ...part })));
  }

  private transaction<T>(work: () => T): T {
    this.db.exec("SAVEPOINT course_map");
    try {
      const result = work();
      this.db.exec("RELEASE course_map");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK TO course_map; RELEASE course_map");
      throw error;
    }
  }

  private course() {
    return this.db
      .prepare(
        `SELECT id, title AS courseTitle, academic_year AS academicYear,
         exam_format AS examFormat, syllabus_source AS source, syllabus_file AS fileName
         FROM courses WHERE learner_id = ? AND name = ?`,
      )
      .get(this.learnerId, this.name) as { id: string } | undefined;
  }

  // Only the fixed table, column and order expressions below enter SQL.
  // Always bind the learner and course, including on the narrower selector path.
  private reader(courseId: string) {
    return <T>(columns: string, table: string, order = "position") =>
      this.db
        .prepare(
          `SELECT ${columns} FROM ${table} WHERE learner_id = ? AND course_id = ? ORDER BY ${order}`,
        )
        .all(this.learnerId, courseId) as T[];
  }

  private graph(courseId: string): CourseMap {
    const rows = this.reader(courseId);
    const items = rows<{ file: string | null; pages: string | null }>(
      `item_key AS id, label, topic_key AS topicId, subtopic, source_quote AS sourceQuote,
       source_file AS file, source_pages AS pages, example_question AS exampleQuestion`,
      "items",
    ).map(({ file, pages, ...fields }) => ({
      ...present(fields),
      ...(file === null ? {} : { source: { fileName: file, pages: JSON.parse(pages!) } }),
    }));
    const edges = rows<{ ambiguous: number | null }>(
      'from_key AS "from", to_key AS "to", confidence, source, any_of_group AS anyOfGroup, ambiguous',
      "item_links",
    ).map(({ ambiguous, ...fields }) => ({
      ...present(fields),
      ...(ambiguous === null ? {} : { ambiguous: Boolean(ambiguous) }),
    }));
    const members = rows<{ group_position: number; item_key: string }>(
      "group_position, item_key",
      "learn_together_members",
      "group_position, member_position",
    );
    const groups = new Map<number, string[]>();
    for (const { group_position, item_key } of members) {
      if (!groups.has(group_position)) groups.set(group_position, []);
      groups.get(group_position)!.push(item_key);
    }
    const learnTogether = Array.from(groups.values(), (itemIds) => ({ itemIds }));
    return CourseMap.parse({ items, edges, learnTogether });
  }

  private papers(courseId: string, files: MapData["files"]): PaperResult[] {
    const rows = this.reader(courseId);
    const papers = new Map<string, PaperResult>();
    const tags = new Map<string, Map<string, PartTags>>();
    for (const { fileName, sections } of rows<{ fileName: string; sections: string }>(
      "file_name AS fileName, sections",
      "papers",
    )) {
      const year = files.find((f) => f.fileName === fileName)!.year;
      papers.set(fileName, {
        fileName,
        year,
        sections: JSON.parse(sections),
        parts: [],
        tags: [],
        unmapped: [],
        rejectedTags: [],
        itemShares: {},
      });
      tags.set(fileName, new Map());
    }
    for (const { fileName, guessed, ...part } of rows<
      PaperResult["parts"][number] & { fileName: string; guessed: number }
    >(
      `file_name AS fileName, part_key AS id, question, label, body AS text, share,
       printed_marks AS marks, full_text AS fullText, primary_guessed AS guessed`,
      "paper_parts",
      "file_name, position",
    )) {
      const paper = papers.get(fileName)!;
      // Rows from before migration 0070 have neither field.
      paper.parts.push(present(part) as PaperResult["parts"][number]);
      const tag: PartTags = { partId: part.id, primary: [], secondary: [] };
      if (guessed) tag.guessed = true;
      paper.tags.push(tag);
      tags.get(fileName)!.set(part.id, tag);
    }
    for (const row of rows<{
      file_name: string;
      part_key: string;
      item_key: string;
      is_primary: number;
    }>(
      "file_name, part_key, item_key, is_primary",
      "paper_part_items",
      "file_name, part_key, is_primary, position",
    )) {
      const tag = tags.get(row.file_name)!.get(row.part_key)!;
      (row.is_primary ? tag.primary : tag.secondary).push(row.item_key);
    }
    for (const paper of papers.values()) {
      paper.itemShares = itemSharesFrom(paper.parts, paper.tags);
      paper.unmapped = paper.tags.filter((t) => t.primary.length === 0).map((t) => t.partId);
    }
    return [...papers.values()];
  }
}

/** A missing optional field stays absent. Preserve zero confidence and false flags. */
function present(fields: object) {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null));
}

/** Check new publications only. Older rows can lack evidence or contain cycles. */
function checkPublication(map: CourseMap, requireEvidence: boolean): void {
  type Vertex = { incoming: number; next: Vertex[] };
  const vertices = new Map<string, Vertex>();
  for (const item of map.items) {
    // SourcePointer already checks page numbers. Only extraction has the original text.
    if (requireEvidence && (!item.source || !item.sourceQuote?.trim())) {
      throw new Error("Each extracted item needs a source pointer and a nonblank quote.");
    }
    vertices.set(item.id, { incoming: 0, next: [] });
  }
  // A2 applies to directed prerequisites only. Leave unknown endpoints to the foreign keys.
  for (const edge of map.edges) {
    const from = vertices.get(edge.from);
    const to = vertices.get(edge.to);
    if (!from || !to) continue;
    from.next.push(to);
    to.incoming++;
  }
  // Kahn's algorithm avoids recursion even for a long prerequisite chain.
  const ready = [...vertices.values()].filter((vertex) => vertex.incoming === 0);
  let remaining = vertices.size;
  while (ready.length) {
    remaining--;
    for (const next of ready.pop()!.next) {
      next.incoming--;
      if (next.incoming === 0) ready.push(next);
    }
  }
  if (remaining) throw new Error("Cannot publish a map with a prerequisite cycle.");
}
