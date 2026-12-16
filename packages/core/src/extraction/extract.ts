// Initial upload, ADR-0050 and ADR-0085. Core owns the sequence, including
// validation before publication. The host supplies file and review interfaces.
import { z } from "zod";
import type { LlmClient } from "../llm/llm.js";
import { CourseMap } from "../map/types.js";
import { loadTunables, type Tunables } from "../tunables/tunables.js";
import { classifyDocument, DocumentKind, findGaps, type Gap } from "./classify.js";
import type { UploadedDocument } from "./document.js";
import { inferSyllabus } from "./emergent-syllabus.js";
import { extractLectureItems } from "./lecture-items.js";
import { checkLinks, proposeLinks } from "./links.js";
import { mergeLectureItems, type Embedder, type MergeRecord } from "./merge.js";
import { readPastPaper, type PaperResult } from "./past-papers.js";
import { readSyllabus, type Syllabus } from "./syllabus.js";
import { lectureProblems, validateExtractedMap, type MapProblem } from "./validate.js";

const FileChoice = z.strictObject({
  fileName: z.string(),
  kind: DocumentKind,
  number: z.number().int().nullable(),
  year: z.number().int().nullable(),
});
export type FileChoice = z.infer<typeof FileChoice>;

export interface ExtractedCourse {
  map: CourseMap;
  files: FileChoice[];
  syllabus: Syllabus;
  /** A5 gaps for re-extraction, including the source of each empty section. */
  uncoveredSections: { fileName: string; title: string; firstPage: number; lastPage: number }[];
  merges: MergeRecord[];
  linkLog: string[];
  papers: PaperResult[];
}

export type ExtractionStep =
  "classify" | "syllabus" | "items" | "merge" | "links" | "validate" | "papers";

export interface ExtractionOptions {
  tunables?: Tunables;
  /** Use the local embedder (ADR-0073). Tests can use the label shortlist alone. */
  embedder?: Embedder | null;
  progress?: (step: ExtractionStep) => void | Promise<void>;
  /** The web adapter returns edits in upload order. Never accept new file names. */
  confirmFiles?: (choices: FileChoice[], gaps: Gap[]) => Promise<unknown>;
  confirmInferred?: (syllabus: Syllabus) => Promise<boolean>;
  save?: (course: ExtractedCourse) => Promise<void>;
}

/** Only fixed guidance is safe to display. Never forward an underlying model error. */
export class CourseInputError extends Error {}

/** Display only the message. Problems and paper results can contain private upload data. */
export class CourseValidationError extends CourseInputError {
  constructor(
    readonly problems: MapProblem[],
    readonly papers: PaperResult[] = [],
  ) {
    super(
      problems.some((p) => p.kind === "cycle")
        ? "The extracted map contains a prerequisite cycle. Check the files and retry."
        : problems.some((p) => p.kind === "unmapped" || p.kind === "tag")
          ? "Some past-paper tags could not be verified. Check the papers and retry."
          : "Lecture passages or section references could not be verified. Check the files and retry.",
    );
  }
}

export async function extractMap(
  llm: LlmClient,
  documents: UploadedDocument[],
  existing: CourseMap,
  options: ExtractionOptions = {},
): Promise<CourseMap> {
  if (existing.items.length || existing.edges.length || existing.learnTogether.length) {
    throw new CourseInputError("Adding to a saved course is not supported yet.");
  }
  if (
    !documents.length ||
    documents.some((d) => !d.name.trim() || !d.pages.some((p) => p.trim()))
  ) {
    throw new CourseInputError("Choose course files containing readable text.");
  }
  if (new Set(documents.map((d) => d.name)).size !== documents.length) {
    throw new CourseInputError("Choose files with distinct names.");
  }

  const tunables = options.tunables ?? (await loadTunables());
  await options.progress?.("classify");
  const classified = await Promise.all(
    documents.map((doc) => classifyDocument(llm, doc, tunables)),
  );
  const choices = classified.map(({ fileName, kind, number, year }) => ({
    fileName,
    kind,
    number,
    year,
  }));
  const files = options.confirmFiles
    ? FileChoice.array()
        .length(documents.length)
        .parse(await options.confirmFiles(choices, findGaps(classified)))
    : choices;
  if (files.some((file, i) => file.fileName !== documents[i]!.name)) {
    throw new CourseInputError("Confirm each uploaded file in order.");
  }
  const byName = new Map(documents.map((doc) => [doc.name, doc]));
  const selected = (kind: DocumentKind) => files.filter((file) => file.kind === kind);
  const lectures = selected("lecture").sort((a, b) => {
    if (a.number === null) return b.number === null ? 0 : 1;
    return b.number === null ? -1 : a.number - b.number;
  });
  if (!lectures.length) throw new CourseInputError("Include at least one lecture.");
  if (selected("syllabus").length > 1) throw new CourseInputError("Select only one syllabus.");
  if (selected("past-paper").some((paper) => paper.year === null)) {
    throw new CourseInputError("Supply an exam year for each past paper.");
  }
  if (selected("mark-scheme").length || selected("supervision").length) {
    throw new CourseInputError(
      "Mark schemes and supervision sheets are not supported yet. Exclude them to continue.",
    );
  }

  await options.progress?.("syllabus");
  const outline = selected("syllabus")[0];
  let syllabus = outline ? await readSyllabus(llm, byName.get(outline.fileName)!) : null;

  await options.progress?.("items");
  const extracted = await Promise.all(
    lectures.map((lecture) =>
      extractLectureItems(llm, byName.get(lecture.fileName)!, syllabus?.topics ?? []),
    ),
  );
  const ids = new Set<string>();
  const uncoveredSections: ExtractedCourse["uncoveredSections"] = [];
  const problems = extracted.flatMap((lecture) =>
    lectureProblems(lecture, byName.get(lecture.fileName)!.pages.length),
  );
  if (problems.length) throw new CourseValidationError(problems);
  for (const lecture of extracted) {
    for (const { itemIds, ...section } of lecture.sections) {
      if (!itemIds.length) uncoveredSections.push({ fileName: lecture.fileName, ...section });
    }
    for (const item of lecture.items) {
      if (ids.has(item.id))
        throw new CourseInputError("Item IDs overlap. Rename the lecture files and retry.");
      ids.add(item.id);
    }
  }
  if (!ids.size)
    throw new CourseInputError("No lecture items were found. Check the files and retry.");
  await options.progress?.("merge");
  const merged = await mergeLectureItems(llm, options.embedder ?? null, extracted, tunables);
  const items = merged.lectures.flatMap((lecture) => lecture.items);
  await options.progress?.("links");
  const proposed = await proposeLinks(llm, merged.lectures);
  await options.progress?.("validate");
  const { edges, learnTogether, log } = checkLinks(merged.lectures, proposed);

  // The fallback needs the checked links, so finish step 1 here (ADR-0050).
  if (!syllabus) {
    const inferred = await inferSyllabus(llm, merged.lectures, edges, tunables);
    syllabus = inferred.syllabus;
    if (!(await options.confirmInferred?.(structuredClone(syllabus)))) {
      throw new CourseInputError("Confirm the inferred syllabus or upload a course outline.");
    }
    for (const item of items) item.topicId = inferred.itemTopics[item.id];
  }

  await options.progress?.("papers");
  const papers: PaperResult[] = [];
  for (const { fileName, year } of selected("past-paper")) {
    const paper = await readPastPaper(llm, byName.get(fileName)!, year, items);
    // Keep unmapped parts and rejected tags for review (A6). Duplicate part
    // IDs are ambiguous because the tagging step joins on that ID.
    if (new Set(paper.parts.map((p) => p.id)).size !== paper.parts.length) {
      throw new CourseInputError("Paper part IDs overlap. Check the paper and retry.");
    }
    papers.push(paper);
  }
  const map = CourseMap.parse({ items, edges, learnTogether });
  const publicationProblems = validateExtractedMap(map, papers);
  if (publicationProblems.length) throw new CourseValidationError(publicationProblems, papers);
  await options.save?.({
    map,
    files,
    syllabus,
    uncoveredSections,
    merges: merged.merges,
    linkLog: log,
    papers,
  });
  return map;
}
