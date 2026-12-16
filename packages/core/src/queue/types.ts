// The question queue: questions written ahead of time, waiting to be asked.
// In the MCP app the student's AI writes them in batches (ADR-0037).

import { z } from "zod";
import { ItemId } from "../map/types.js";

export const QuestionFormat = z.enum(["multiple-choice", "free-text"]);
export type QuestionFormat = z.infer<typeof QuestionFormat>;

const text = z.string().regex(/\S/, "Expected non-blank text");

/** One part of a marking rubric. Each part marks exactly one item (ADR-0039). */
export const RubricPart = z.strictObject({
  itemId: ItemId,
  marks: z.number().positive(),
  /** What a full-mark answer to this part contains. */
  criteria: text,
});
export type RubricPart = z.infer<typeof RubricPart>;

const content = {
  prompt: text,
  /** The items the question needs: its row of the Q-matrix (ADR-0009). */
  itemIds: z.array(ItemId.regex(/\S/)).min(1),
  rubric: z.array(RubricPart).describe("One part per distinct chosen item ID, in any order"),
};
const version = z.literal(1);
const answerType = {
  "free-text": "text",
  "multiple-choice": "single-choice",
} as const satisfies Record<QuestionFormat, string>;
const freeText = z.strictObject({
  ...content,
  version,
  format: z.literal("free-text"),
  answerType: z.literal(answerType["free-text"]),
});
const multipleChoice = z.strictObject({
  ...content,
  version,
  format: z.literal("multiple-choice"),
  answerType: z.literal(answerType["multiple-choice"]),
  options: z.array(text).min(2),
  correctOption: z.number().int().nonnegative().describe("Zero-based index of the right option"),
});

// A stored question can predate versioning. Its format and rubric rules still apply.
const fields = z.strictObject({
  ...content,
  version: version.optional(),
  answerType: z.enum(answerType).optional(),
  format: QuestionFormat,
  options: multipleChoice.shape.options.optional(),
  correctOption: multipleChoice.shape.correctOption.optional(),
});

function checkSpec(spec: z.infer<typeof fields>, ctx: z.RefinementCtx) {
  const remaining = new Set(spec.itemIds);
  if (
    remaining.size !== spec.itemIds.length ||
    !spec.rubric.every(({ itemId }) => remaining.delete(itemId)) ||
    remaining.size !== 0
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["rubric"],
      message: "Expected distinct chosen items and one rubric part per item",
    });
  }

  const expected = spec.version === undefined ? undefined : answerType[spec.format];
  if (spec.answerType !== expected) {
    ctx.addIssue({
      code: "custom",
      path: ["answerType"],
      message: "Answer type must match version and format",
    });
  }
  if (spec.format === "free-text") {
    if (spec.options !== undefined || spec.correctOption !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Free text cannot have options or an answer index",
      });
    }
    return;
  }
  if (!spec.options || new Set(spec.options.map((s) => s.trim())).size !== spec.options.length) {
    ctx.addIssue({ code: "custom", path: ["options"], message: "Expected distinct options" });
  }
  if (
    spec.correctOption === undefined ||
    (spec.options && spec.correctOption >= spec.options.length)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["correctOption"],
      message: "Expected an index into the options",
    });
  }
}

/** What a question author supplies, before storage metadata is assigned (ADR-0080). */
export const QuestionSpec = z
  .discriminatedUnion("format", [freeText, multipleChoice])
  .superRefine(checkSpec);
export type QuestionSpec = z.infer<typeof QuestionSpec>;

/** Project the prompt for the tool result and chat log. Hosts can also display arguments. */
export function questionForChat(question: string | QuestionSpec): {
  format?: QuestionFormat;
  prompt: string;
} {
  // Plain text can also be the displayed copy of a multiple-choice question.
  if (typeof question === "string") return { prompt: question };
  const { format, prompt } = question;
  if (question.format === "free-text") return { format, prompt };
  const choices = question.options.map((option, i) => `${i + 1}. ${option}`);
  return { format, prompt: [prompt, ...choices].join("\n") };
}

// Check the displayed text, even inside prose, code fences and incomplete JSON.
// Normalize escapes only for matching. Never rewrite the learner's question.
export function containsMarkingField(text: string): boolean {
  // JSON escapes use four hex digits per code unit (RFC 8259 §7).
  const visible = text
    .replace(/\\[nrt]/g, " ")
    .replace(/\\u([\da-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replaceAll("\\", "");
  return (
    /["'](?:rubric|correctOption)["']\s*:/.test(visible) ||
    (visible.includes("{") && /[{,]\s*(?:rubric|correctOption)\s*:/.test(visible))
  );
}

/** Queue records carry storage metadata in addition to the author's fields. */
export const Question = fields
  .extend({
    id: z.string().min(1),
    /** LLM estimate of difficulty on the IRT scale (C4); null until estimated. */
    difficulty: z.number().nullable(),
    /** ISO time the question was written. */
    createdAt: z.string().datetime(),
  })
  .superRefine(checkSpec);
export type Question = z.infer<typeof Question>;

// The previous file format allowed incomplete choices, empty rubrics and
// extra fields. Keep these records intact. Never fall back for a v1 payload.
const legacyQuestion = z.looseObject({
  ...Question.shape,
  version: z.never().optional(),
  answerType: z.never().optional(),
  prompt: z.string().min(1),
  itemIds: z.array(ItemId).min(1),
  options: z.array(z.string()).optional(),
  rubric: z.array(z.looseObject({ ...RubricPart.shape, criteria: z.string().min(1) })),
});

/** Questions waiting to be asked, in the order they were added. */
export const QuestionQueue = z.array(z.union([Question, legacyQuestion]));
export type QuestionQueue = z.infer<typeof QuestionQueue>;
