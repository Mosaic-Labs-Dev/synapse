import type { CourseMap } from "../map/types.js";
import type { LectureItems } from "./lecture-items.js";
import { hasPrerequisiteCycle } from "./links.js";
import { tagsForPart, type PaperResult } from "./past-papers.js";

export type MapProblem =
  | { kind: "section"; fileName: string; title: string }
  | { kind: "orphan" | "passage"; itemId: string }
  | { kind: "cycle" }
  | { kind: "unmapped"; fileName: string; partId: string }
  | { kind: "tag"; fileName: string; partId: string; itemId: string };

/** Check the original lecture before merging can hide an orphan or an ungrounded item.
 * checkLectureItems already searched each quote on its cited pages. */
export function lectureProblems(lecture: LectureItems, pageCount: number): MapProblem[] {
  const problems: MapProblem[] = [];
  const grouped = new Set<string>();
  for (const section of lecture.sections) {
    if (section.firstPage > section.lastPage || section.lastPage > pageCount) {
      problems.push({ kind: "section", fileName: lecture.fileName, title: section.title });
      continue;
    }
    for (const id of section.itemIds) grouped.add(id);
  }
  for (const { id } of lecture.items) {
    if (!grouped.has(id)) problems.push({ kind: "orphan", itemId: id });
  }
  for (const itemId of lecture.ungrounded) problems.push({ kind: "passage", itemId });
  return problems;
}

/** Check the surviving graph and the supplied parts after tagging, before publication. */
export function validateExtractedMap(map: CourseMap, papers: PaperResult[]): MapProblem[] {
  const problems: MapProblem[] = [];
  if (hasPrerequisiteCycle(map.edges)) problems.push({ kind: "cycle" });
  const surviving = new Set<string>();
  for (const item of map.items) {
    surviving.add(item.id);
    if (!item.source?.pages.length || !item.sourceQuote?.trim()) {
      problems.push({ kind: "passage", itemId: item.id });
    }
  }
  for (const { fileName, parts, tags, rejectedTags, unmapped } of papers) {
    const missing = new Set(unmapped);
    const supplied = new Set(parts.map((part) => part.id));
    for (const tag of tags) {
      if (!supplied.has(tag.partId)) continue;
      for (const itemId of [...tag.primary, ...tag.secondary]) {
        if (!surviving.has(itemId)) {
          problems.push({ kind: "tag", fileName, partId: tag.partId, itemId });
        }
      }
    }
    for (const id of supplied) {
      if (!tagsForPart(id, tags).primary.length) missing.add(id);
    }
    for (const partId of missing) problems.push({ kind: "unmapped", fileName, partId });
    // The reader removes invalid IDs from tags but keeps the rejection evidence.
    for (const rejected of rejectedTags) problems.push({ kind: "tag", fileName, ...rejected });
  }
  return problems;
}
