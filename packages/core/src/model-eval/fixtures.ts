// The fixture cases for the model quality bar (ADR-0158, #831), and how to read
// them. The cases live in packages/core/test/fixtures/model-quality; its README
// says how each reference was built.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { Item, ItemId } from "../map/types.js";
import { QuestionSpec } from "../queue/types.js";
import { RetrievalVerdict } from "../model/step-evidence.js";
import { findSpan } from "./scoring.js";

export const DEFAULT_MODEL_EVAL_FIXTURES_DIR = fileURLToPath(
  new URL("../../test/fixtures/model-quality/", import.meta.url),
);

const text = z.string().regex(/\S/, "Expected non-blank text");

const Document = z.strictObject({ name: text, pages: z.array(z.string()).min(1) });

const ReferenceItem = z.strictObject({
  id: ItemId,
  label: text,
  /** Sentences copied exactly from a lecture that state this idea. */
  anchors: z.array(text).min(1),
});

export const ExtractionCase = z
  .strictObject({
    id: text,
    documents: z.array(Document).min(1),
    reference: z.strictObject({
      items: z.array(ReferenceItem).min(1),
      /** `from` is needed for `to`, as the text states. */
      edges: z.array(z.strictObject({ from: ItemId, to: ItemId, why: text })),
      /** Two ideas the text never connects. */
      nonEdges: z.array(z.strictObject({ a: ItemId, b: ItemId, why: text })),
    }),
  })
  .superRefine((value, ctx) => {
    const ids = new Set(value.reference.items.map((item) => item.id));
    if (ids.size !== value.reference.items.length) {
      ctx.addIssue({ code: "custom", message: "Reference item IDs must be distinct" });
    }
    const pairs = [
      ...value.reference.edges.map((e) => [e.from, e.to]),
      ...value.reference.nonEdges.map((e) => [e.a, e.b]),
    ];
    for (const [a, b] of pairs) {
      if (!ids.has(a!) || !ids.has(b!) || a === b) {
        ctx.addIssue({ code: "custom", message: `Link ${a} → ${b} must join two reference items` });
      }
    }
    for (const item of value.reference.items) {
      for (const anchor of item.anchors) {
        if (!value.documents.some((doc) => findSpan(doc.pages, anchor))) {
          ctx.addIssue({ code: "custom", message: `Anchor of ${item.id} is not in any document` });
        }
      }
    }
  });
export type ExtractionCase = z.infer<typeof ExtractionCase>;

export const QuestionWritingCase = z.strictObject({
  id: text,
  items: z.array(Item.required({ sourceQuote: true })).min(1),
  /** The lecture text the items come from: all the judge sees besides the question. */
  sourcePassage: text,
  /** An answer stating a known misconception. Every rubric part should give it zero. */
  wrongAnswer: text,
});
export type QuestionWritingCase = z.infer<typeof QuestionWritingCase>;

const ReferencePart = z.strictObject({
  itemId: ItemId,
  /** Whole marks the reference awards this part. */
  marks: z.number().int().nonnegative(),
  retrieval: RetrievalVerdict.optional(),
  carriedFrom: ItemId.optional(),
});

const MarkingAnswer = z.strictObject({
  id: text,
  answer: text,
  reference: z.array(ReferencePart).min(1),
  why: text,
});

export const MarkingQuestion = z
  .strictObject({
    id: text,
    question: QuestionSpec,
    answers: z.array(MarkingAnswer).min(1),
  })
  .superRefine((value, ctx) => {
    if (value.question.answerType !== "text") {
      ctx.addIssue({ code: "custom", message: "Marking cases use free-text questions" });
      return;
    }
    const parts = new Map(value.question.rubric.map((part) => [part.itemId, part.marks]));
    for (const answer of value.answers) {
      const ids = answer.reference.map((part) => part.itemId);
      if (ids.length !== parts.size || !ids.every((id) => parts.has(id))) {
        ctx.addIssue({ code: "custom", message: `${answer.id} needs one reference per part` });
      }
      for (const part of answer.reference) {
        if (part.marks > (parts.get(part.itemId) ?? 0)) {
          ctx.addIssue({
            code: "custom",
            message: `${answer.id} awards more than the part's marks`,
          });
        }
      }
    }
  });
export type MarkingQuestion = z.infer<typeof MarkingQuestion>;

export const ModelEvalFixtures = z.strictObject({
  extraction: z.array(ExtractionCase).min(1),
  questionWriting: z.array(QuestionWritingCase).min(1),
  marking: z.array(MarkingQuestion).min(1),
});
export type ModelEvalFixtures = z.infer<typeof ModelEvalFixtures>;

/** The fixtures, checked, with a hash of their files so a result names the cases it used. */
export async function loadModelEvalFixtures(
  dir: string = DEFAULT_MODEL_EVAL_FIXTURES_DIR,
): Promise<{ fixtures: ModelEvalFixtures; sha256: string }> {
  const files = ["extraction.json", "question-writing.json", "marking.json"] as const;
  const [extraction, questionWriting, marking] = await Promise.all(
    files.map((file) => readFile(join(dir, file), "utf8")),
  );
  const hash = createHash("sha256");
  for (const raw of [extraction!, questionWriting!, marking!])
    hash.update(raw.replace(/\r\n/g, "\n"));
  const fixtures = ModelEvalFixtures.parse({
    extraction: JSON.parse(extraction!).cases,
    questionWriting: JSON.parse(questionWriting!).cases,
    marking: JSON.parse(marking!).questions,
  });
  return { fixtures, sha256: hash.digest("hex") };
}
