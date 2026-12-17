import type { DatabaseSync } from "node:sqlite";
import type { ExtractedCourse } from "../extraction/extract.js";
import { itemSharesFrom, type PaperResult, type PartTags } from "../extraction/past-papers.js";
import { CourseMap } from "../map/types.js";
import { checkedMapData, type MapData } from "./map-data.js";
import { SourcePages } from "./source-pages.js";
import { writeMap } from "./write-map.js";

// Earlier stage-by-stage callers supplied MapData without a coverage check.
type MapPublication = MapData & Partial<Pick<ExtractedCourse, "uncoveredSections" | "sourcePages">>;
type UncoveredSection = ExtractedCourse["uncoveredSections"][number];

/** Refusal of a course whose extraction reported lecture sections without items
 * (A5, ADR-0122). Carries each gap's file, heading and pages so the upload can
 * point the learner at what to repair. Nothing was written. */
export class UncoveredSectionsError extends Error {
  readonly sections: readonly UncoveredSection[];
  constructor(sections: readonly UncoveredSection[]) {
    const where = sections
      .map((s) => `${s.fileName}: "${s.title}" (pages ${s.firstPage}-${s.lastPage})`)
      .join("; ");
    super(`Refused a course with uncoveredSections: ${where}`);
    this.name = "UncoveredSectionsError";
    this.sections = sections.map((s) => ({ ...s }));
  }
}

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
  constructor(
    private readonly db: DatabaseSync,
    private readonly learnerId: string,
  ) {}

  /** Pass this directly as extraction's save callback. No legacy imports. */
  readonly save = async (course: MapPublication): Promise<void> => {
    // Migration 0004 cannot retain A5 gaps. Check before MapData strips this field.
    if ("uncoveredSections" in course) {
      const gaps = course.uncoveredSections;
      if (!Array.isArray(gaps)) {
        throw new Error("Expected an empty uncoveredSections array when supplied.");
      }
      if (gaps.length !== 0) {
        if (!gaps.every(isSection)) {
          throw new Error("Expected an empty uncoveredSections array when supplied.");
        }
        throw new UncoveredSectionsError(gaps);
      }
    }
    const data = checkedMapData(course);
    checkPublication(data.map, "uncoveredSections" in course);
    const pages = course.sourcePages ?? [];
    this.transaction(() => {
      writeMap(this.db, this.learnerId, data);
      // Page text for the lesson review (#707), in the same savepoint as the map.
      const store = new SourcePages(this.db);
      for (const file of pages) store.write(this.learnerId, file);
    });
  };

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
      const files = rows<MapData["files"][number]>(
        "file_name AS fileName, kind, number, year",
        "source_files",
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
         FROM courses WHERE learner_id = ?`,
      )
      .get(this.learnerId) as { id: string } | undefined;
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
    for (const { fileName, ...part } of rows<PaperResult["parts"][number] & { fileName: string }>(
      "file_name AS fileName, part_key AS id, question, label, body AS text, share",
      "paper_parts",
      "file_name, position",
    )) {
      const paper = papers.get(fileName)!;
      paper.parts.push(part);
      const tag = { partId: part.id, primary: [], secondary: [] };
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
    for (const paper of papers.values()) paper.itemShares = itemSharesFrom(paper.parts, paper.tags);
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
