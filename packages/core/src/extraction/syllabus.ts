// Extraction step 1: the syllabus sets the topic outline and the scope of the
// exam (ADR-0050).

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import { NotImplementedError } from "../not-implemented.js";
import type { UploadedDocument } from "./document.js";

/** One topic in the syllabus. */
export const SyllabusTopic = z.object({
  /** Short stable ID, such as "job-search". */
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  /** What the topic covers, as the syllabus words it. */
  summary: z.string(),
  /** The lectures that cover it, as the syllabus names or numbers them. */
  lectures: z.array(z.string()),
});
export type SyllabusTopic = z.infer<typeof SyllabusTopic>;

/** What the model reads out of a syllabus document. */
export const SyllabusContent = z.object({
  courseTitle: z.string(),
  /** The academic year the syllabus is for, as written, such as "2026-27"; null if not stated. */
  academicYear: z.string().nullable(),
  /** How the course is examined, if the syllabus says, such as "one 3-hour paper, answer 3 of 8". */
  examFormat: z.string().nullable(),
  topics: z.array(SyllabusTopic).min(1),
});
export type SyllabusContent = z.infer<typeof SyllabusContent>;

/**
 * Where the syllabus came from. "inferred" is weaker at spotting topics dropped
 * from the course (ADR-0050 step 1).
 */
export type SyllabusSource = "uploaded" | "found-online" | "inferred";

export interface Syllabus extends SyllabusContent {
  source: SyllabusSource;
  /** The file it was read from, for an uploaded syllabus. */
  fileName: string | null;
}

const SYSTEM = `You read a course syllabus or course outline for one exam paper.
List the topics that can be examined, in the order the course teaches them.
Use the syllabus's own structure and wording; do not add topics it doesn't list.
Reply with only a JSON object:
{"courseTitle": string, "academicYear": string or null, "examFormat": string or null,
 "topics": [{"id": short lowercase-hyphenated id, "title": string, "summary": what it covers, "lectures": [the lectures that cover it, as named in the syllabus]}]}`;

/** Reads the topic outline from an uploaded syllabus. */
export async function readSyllabus(llm: LlmClient, doc: UploadedDocument): Promise<Syllabus> {
  const text = doc.pages.map((page, i) => `--- page ${i + 1} ---\n${page}`).join("\n");
  const content = await completeJson(
    llm,
    { system: SYSTEM, messages: [{ role: "user", content: text }], maxTokens: 16000 },
    SyllabusContent,
  );
  const ids = content.topics.map((t) => t.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("The syllabus has two topics with the same ID.");
  }
  return { ...content, source: "uploaded", fileName: doc.name };
}

/** TODO(#33): search for the official syllabus and have the student confirm it (ADR-0023). */
export async function findSyllabusOnline(_llm: LlmClient, _course: string): Promise<Syllabus> {
  throw new NotImplementedError("Finding a syllabus online", 33);
}

/** TODO(#34): infer a syllabus from lecture headings and recent past papers, marked "inferred". */
export async function inferSyllabus(
  _llm: LlmClient,
  _lectures: UploadedDocument[],
  _pastPapers: UploadedDocument[],
): Promise<Syllabus> {
  throw new NotImplementedError("Inferring a syllabus", 34);
}
