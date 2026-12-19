// Extraction step 0: sort the uploaded files (ADR-0050).
//
// The model reads the start of each file and says what kind it is; code checks
// the answer and looks for gaps. The result is the data behind the student's
// confirmation screen.

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import type { Tunables } from "../tunables/tunables.js";
import {
  imagesForPages,
  orderedImages,
  pageHasText,
  pageListing,
  type UploadedDocument,
} from "./document.js";

/** The kinds of file in ADR-0050 step 0. */
export const DocumentKind = z.enum([
  "lecture",
  "supervision",
  "past-paper",
  "mark-scheme",
  "syllabus",
  "other",
]);
export type DocumentKind = z.infer<typeof DocumentKind>;

/** What the model says about one file. */
export const Classification = z.object({
  kind: DocumentKind,
  /** The document's own title, if it has one. */
  title: z.string(),
  /** In a few words, what the file actually is, such as "examiner's report on the 2023 paper". */
  description: z.string(),
  /**
   * The exam year for a past paper, or for the paper a mark scheme belongs to
   * (this links the two); otherwise the year the file is about, or null.
   */
  year: z.number().int().nullable(),
  /** The lecture or supervision number, if it has one. */
  number: z.number().int().nullable(),
  /**
   * The last number a file covers, when it covers several, such as a double
   * lecture numbered "3-4". Null when it covers just one.
   */
  numberEnd: z.number().int().nullable(),
  /** How sure the model is, from 0 to 1. */
  confidence: z.number().min(0).max(1),
  reason: z.string(),
});
export type Classification = z.infer<typeof Classification>;

/** One row of the confirmation screen. */
export interface ClassifiedFile extends Classification {
  fileName: string;
  /** Pages in the file, and how many had any text. Few text pages means scans or images. */
  pageCount: number;
  pagesWithText: number;
}

export interface Gap {
  kind: "no-syllabus" | "no-past-papers" | "missing-number" | "duplicate-number";
  message: string;
}

export const CLASSIFY_SYSTEM = `You sort a student's course files for one exam paper.
For each file, decide what kind it is:
- "lecture": lecture slides or notes
- "supervision": a supervision, tutorial, class or problem sheet
- "past-paper": a past exam paper (questions only)
- "mark-scheme": a mark scheme, examiner's report, model answers or study aid for a past paper; give that paper's exam year as "year"
- "syllabus": the course outline, syllabus or reading list
- "other": anything else
Reply with only a JSON object with these fields:
{"kind": one of the kinds above, "title": the document's own title, "description": a few words on what the file actually is,
 "year": the exam year for a past paper or the year the file is about, or null,
 "number": the lecture or supervision number, or null,
 "numberEnd": the last number when the file covers several, such as 4 for "Lecture 3-4", or null,
 "confidence": a number from 0 to 1, "reason": one sentence}`;

/** Classifies one file from its first pages (tunable C46). */
export async function classifyDocument(
  llm: LlmClient,
  doc: UploadedDocument,
  tunables: Tunables,
  options: { hideName?: boolean } = {},
): Promise<ClassifiedFile> {
  const pagesToRead = tunables.number("C46");
  const read = doc.pages.slice(0, pagesToRead);
  // Pages with no text go as images when the app rendered them (#44).
  const images = imagesForPages(
    llm,
    doc,
    read.map((_, i) => i),
  );
  const excerpt = pageListing(read, images);
  const header = options.hideName ? "File name: (hidden)" : `File name: ${doc.name}`;

  const classification = await completeJson(
    llm,
    {
      system: CLASSIFY_SYSTEM,
      messages: [
        {
          role: "user",
          content: `${header}\nPages in file: ${doc.pages.length}\n\n${excerpt}`,
          ...(images.size > 0 ? { images: orderedImages(images) } : {}),
        },
      ],
      maxTokens: 16000,
    },
    Classification,
  );

  return {
    fileName: doc.name,
    pageCount: doc.pages.length,
    pagesWithText: doc.pages.filter(pageHasText).length,
    ...classification,
  };
}

/** Looks for gaps the student should know about (ADR-0050 step 0). */
export function findGaps(files: ClassifiedFile[]): Gap[] {
  const gaps: Gap[] = [];
  const ofKind = (kind: DocumentKind) => files.filter((f) => f.kind === kind);

  if (ofKind("syllabus").length === 0) {
    gaps.push({ kind: "no-syllabus", message: "No syllabus or course outline was found." });
  }
  if (ofKind("past-paper").length === 0) {
    gaps.push({ kind: "no-past-papers", message: "No past papers were found." });
  }

  for (const kind of ["lecture", "supervision"] as const) {
    // A model can return an arbitrarily wide interval. Report ranges without
    // allocating one entry for every possible number between uploaded files.
    const spans = ofKind(kind)
      .flatMap(({ number, numberEnd }) =>
        number === null ? [] : [{ start: number, end: Math.max(number, numberEnd ?? number) }],
      )
      .sort((a, b) => a.start - b.start);
    let highest: number | undefined;
    for (const { start, end } of spans) {
      if (highest !== undefined && start <= highest) {
        const last = Math.min(end, highest);
        const overlap = last === start ? start : start + "–" + last;
        gaps.push({
          kind: "duplicate-number",
          message: `More than one ${kind} is numbered ${overlap}.`,
        });
      }
      const firstMissing = Math.max(0, highest ?? 0) + 1;
      if (start > firstMissing) {
        const message =
          start - 1 === firstMissing
            ? `${capitalise(kind)} ${firstMissing} is missing.`
            : `${capitalise(kind)}s ${firstMissing}–${start - 1} are missing.`;
        gaps.push({ kind: "missing-number", message });
      }
      highest = Math.max(highest ?? end, end);
    }
  }
  return gaps;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
