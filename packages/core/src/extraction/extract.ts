import type { LlmClient } from "../llm/llm.js";
import type { CourseMap } from "../map/types.js";
import { NotImplementedError } from "../not-implemented.js";

/** One uploaded document, before we know what kind it is. */
export interface UploadedDocument {
  name: string;
  text: string;
}

/**
 * Turns uploaded documents into map items and prerequisite edges, merged into
 * the existing map so item IDs stay stable (ADR-0009, ADR-0016, ADR-0018).
 *
 * TODO(#4): classify each document (lecture, supervision sheet, past paper,
 * syllabus), extract items and edges through `llm`, validate in code (schema,
 * no cycles, direct links only), and merge.
 */
export async function extractMap(
  _llm: LlmClient,
  _documents: UploadedDocument[],
  _existing: CourseMap,
): Promise<CourseMap> {
  throw new NotImplementedError("Map extraction", 4);
}
