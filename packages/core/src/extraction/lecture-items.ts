// Extraction step 2: turn a lecture into items (ADR-0050).
//
// One request per lecture (tunable C35). The model returns the lecture's
// sections and the items in each, every item with the pages it came from, a
// quote from them and one example question. Code then checks:
// - grounding: the quote really appears on the cited pages;
// - coverage: every section produced at least one item (A5).
// Problems are flagged for re-extraction and hand-checking, never silently kept.

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import type { Item } from "../map/types.js";
import type { UploadedDocument } from "./document.js";
import type { SyllabusTopic } from "./syllabus.js";

const ExtractedSection = z.object({
  title: z.string().min(1),
  firstPage: z.number().int().positive(),
  lastPage: z.number().int().positive(),
});

const ExtractedItem = z.object({
  /** Short lowercase-hyphenated name; code makes it unique. */
  slug: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
  /** Index into `sections`. */
  section: z.number().int().nonnegative(),
  /** The subtopic the item belongs to: a named idea that has several items in it. */
  subtopic: z.string().min(1),
  pages: z.array(z.number().int().positive()).min(1),
  sourceQuote: z.string().min(1),
  /** One question testing only this item (style "question"). */
  exampleQuestion: z.string().min(1).optional(),
  /** A few words on what the item tests (style "tests"). */
  tests: z.string().min(1).optional(),
  /** ID of the syllabus topic it belongs to, or null. */
  topicId: z.string().nullable(),
});

export const LectureExtraction = z.object({
  sections: z.array(ExtractedSection).min(1),
  items: z.array(ExtractedItem),
});
export type LectureExtraction = z.infer<typeof LectureExtraction>;

export interface SectionResult {
  title: string;
  firstPage: number;
  lastPage: number;
  itemIds: string[];
}

export interface LectureItems {
  fileName: string;
  sections: SectionResult[];
  items: Item[];
  /** Items whose quote was not found on the cited pages. */
  ungrounded: string[];
  /** Sections that produced no item (A5). */
  uncoveredSections: string[];
}

/**
 * How each item proves it is one testable idea (#55):
 * - "question": one example question that tests only the item (the default);
 * - "tests": a few words on what it tests, which is cheaper;
 * - "none": nothing extra.
 */
export type ItemCheckStyle = "question" | "tests" | "none";

const CHECK_WORDING: Record<ItemCheckStyle, { ask: string; field: string }> = {
  question: {
    ask: "Each item comes with one example question that tests only that item,",
    field: '"exampleQuestion": string, ',
  },
  tests: {
    ask: 'Each item comes with "tests": a few words on the one thing it tests (not a full question),',
    field: '"tests": a few words, ',
  },
  none: { ask: "For each item give", field: "" },
};

/** The instructions for step 2. Exported so caches can tell when they change. */
export function lectureItemsSystem(style: ItemCheckStyle = "question"): string {
  const { ask, field } = CHECK_WORDING[style];
  return `You turn one lecture into testable items for an exam tutor.

Items must be atomic: one idea that one short question can test on its own, such as one
definition, one assumption, one step or result of a model, one prediction, or one empirical
finding with its method. The test: if you can think of several questions about it that each
check something different, it is a subtopic, not an item, so split it into those separate items.
For example, "the discrimination coefficient" is a subtopic. Its items include the definition
of the coefficient, how it enters the employer's hiring decision, the wage gap it implies, and
why competition may erode it.

Group items under subtopics (the named ideas of the lecture), and subtopics under the lecture's
sections (its own headings, with page ranges). ${ask} the pages it comes from, and a short quote
copied exactly from those pages.
Skip title pages, outlines, reading lists and administrative slides.

Reply with only a JSON object:
{"sections": [{"title": string, "firstPage": number, "lastPage": number}],
 "items": [{"slug": short-lowercase-hyphenated, "label": short name, "section": index into sections,
            "subtopic": the subtopic's name, "pages": [numbers], "sourceQuote": exact text from those pages,
            ${field}"topicId": one of the topic ids given, or null}]}`;
}

/** The default instructions. */
export const LECTURE_ITEMS_SYSTEM = lectureItemsSystem("question");

/** Extracts the items of one lecture and checks them. */
export async function extractLectureItems(
  llm: LlmClient,
  lecture: UploadedDocument,
  topics: SyllabusTopic[],
  style: ItemCheckStyle = "question",
): Promise<LectureItems> {
  const topicList = topics.map((t) => `- ${t.id}: ${t.title}`).join("\n");
  const text = lecture.pages.map((page, i) => `--- page ${i + 1} ---\n${page}`).join("\n");
  const extraction = await completeJson(
    llm,
    {
      system: lectureItemsSystem(style),
      messages: [
        {
          role: "user",
          content: `Syllabus topics:\n${topicList}\n\nLecture file: ${lecture.name}\n\n${text}`,
        },
      ],
      maxTokens: 64000,
    },
    LectureExtraction,
  );
  return checkLectureItems(lecture, extraction, new Set(topics.map((t) => t.id)));
}

/** The code checks on a lecture's extraction. Exported for testing. */
export function checkLectureItems(
  lecture: UploadedDocument,
  extraction: LectureExtraction,
  topicIds: Set<string>,
): LectureItems {
  const prefix = slugify(lecture.name.replace(/\.pdf$/i, ""));
  const usedIds = new Set<string>();
  const sections: SectionResult[] = extraction.sections.map((s) => ({ ...s, itemIds: [] }));
  const items: Item[] = [];
  const ungrounded: string[] = [];

  for (const extracted of extraction.items) {
    const id = uniqueId(`${prefix}-${extracted.slug}`, usedIds);
    const pages = extracted.pages.filter((p) => p <= lecture.pages.length);
    items.push({
      id,
      label: extracted.label,
      subtopic: extracted.subtopic,
      sourceQuote: extracted.sourceQuote,
      ...(extracted.exampleQuestion ? { exampleQuestion: extracted.exampleQuestion } : {}),
      ...(extracted.tests ? { tests: extracted.tests } : {}),
      source: { fileName: lecture.name, pages: pages.length ? pages : [1] },
      ...(extracted.topicId && topicIds.has(extracted.topicId)
        ? { topicId: extracted.topicId }
        : {}),
    });
    if (!quoteAppears(extracted.sourceQuote, pages, lecture)) ungrounded.push(id);
    sections[extracted.section]?.itemIds.push(id);
  }

  return {
    fileName: lecture.name,
    sections,
    items,
    ungrounded,
    uncoveredSections: sections.filter((s) => s.itemIds.length === 0).map((s) => s.title),
  };
}

/**
 * Whether the quote appears on the cited pages. PDF text breaks lines and
 * hyphenates oddly, so compare letters and digits only, ignoring case.
 */
export function quoteAppears(quote: string, pages: number[], lecture: UploadedDocument): boolean {
  const needle = normalise(quote);
  if (needle.length === 0) return false;
  return pages.some((p) => normalise(lecture.pages[p - 1] ?? "").includes(needle));
}

// Stands in for a ligature (fi, fl, ff, ffi, ffl), however the PDF encoded it.
const LIGATURE = "\u0001";

function normalise(text: string): string {
  return (
    text
      // NFKC turns ligature characters such as "ﬁ" back into plain letters.
      .normalize("NFKC")
      .toLowerCase()
      // Some PDFs encode a ligature as a control character instead.
      // eslint-disable-next-line no-control-regex -- matching control characters is the point
      .replace(/[\u0000-\u0008\u000e-\u001f]/g, LIGATURE)
      .replace(/ffi|ffl|ff|fi|fl/g, LIGATURE)
      // eslint-disable-next-line no-control-regex -- keeps the ligature marker
      .replace(/[^\p{L}\p{N}\u0001]+/gu, "")
  );
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}
