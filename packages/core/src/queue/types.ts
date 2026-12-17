// The question queue: questions written ahead of time, waiting to be asked.
// In the MCP app the student's AI writes them in batches (ADR-0037).

import { z } from "zod";
import { ItemId } from "../map/types.js";
import { NumericalRule } from "./numerical.js";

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

/** A rubric part of a numerical question. Without a rule, code may not mark it (C71). */
export const NumericalRubricPart = RubricPart.extend({
  numerical: NumericalRule.optional().describe("The evidenced rule for this part (ADR-0099)"),
});
export type NumericalRubricPart = z.infer<typeof NumericalRubricPart>;

const content = {
  prompt: text,
  /** The items the question needs: its row of the Q-matrix (ADR-0009). */
  itemIds: z.array(ItemId.regex(/\S/)).min(1),
  rubric: z.array(RubricPart).describe("One part per distinct chosen item ID, in any order"),
};
const version = z.literal(1);
const freeText = z.strictObject({
  ...content,
  version,
  format: z.literal("free-text"),
  answerType: z.literal("text"),
});
const expression = freeText.extend({
  answerType: z.literal("expression"),
  expectedLatex: text.describe("Answer key in LaTeX. Keep it out of the displayed prompt."),
});
const numerical = freeText.extend({
  answerType: z.literal("numerical"),
  rubric: z
    .array(NumericalRubricPart)
    .describe("One part per distinct chosen item ID, in any order"),
});
const multipleChoice = z.strictObject({
  ...content,
  version,
  format: z.literal("multiple-choice"),
  answerType: z.literal("single-choice"),
  options: z.array(text).min(2),
  correctOption: z.number().int().nonnegative().describe("Zero-based index of the right option"),
  /** The misconception each distractor stands for (ADR-0042). Optional for older questions. */
  misconceptions: z
    .array(text.nullable())
    .optional()
    .describe(
      "One entry per option, in the same order: a short label of the misconception a learner " +
        "who picks that wrong option probably holds. Null for the correct option and for any " +
        "option without one. Keep labels out of the prompt and choices.",
    ),
});

// A stored question can predate versioning. Its format and rubric rules still apply.
const fields = z.strictObject({
  ...content,
  rubric: numerical.shape.rubric,
  version: version.optional(),
  answerType: z.enum(["text", "expression", "numerical", "single-choice"]).optional(),
  expectedLatex: expression.shape.expectedLatex.optional(),
  format: QuestionFormat,
  options: multipleChoice.shape.options.optional(),
  correctOption: multipleChoice.shape.correctOption.optional(),
  misconceptions: multipleChoice.shape.misconceptions,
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

  const validAnswerType =
    spec.version === undefined
      ? spec.answerType === undefined
      : spec.format === "multiple-choice"
        ? spec.answerType === "single-choice"
        : spec.answerType === "text" ||
          spec.answerType === "expression" ||
          spec.answerType === "numerical";
  if (!validAnswerType) {
    ctx.addIssue({
      code: "custom",
      path: ["answerType"],
      message: "Answer type must match version and format",
    });
  }
  if ((spec.answerType === "expression") !== (spec.expectedLatex !== undefined)) {
    ctx.addIssue({
      code: "custom",
      path: ["expectedLatex"],
      message: "Only expression questions require and allow a LaTeX key",
    });
  }
  spec.rubric.forEach((part, i) => {
    if (part.numerical !== undefined && spec.answerType !== "numerical") {
      ctx.addIssue({
        code: "custom",
        path: ["rubric", i, "numerical"],
        message: "Only numerical questions allow a numerical rule",
      });
    }
  });
  if (spec.format === "free-text") {
    if (
      spec.options !== undefined ||
      spec.correctOption !== undefined ||
      spec.misconceptions !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Free text cannot have options, an answer index or misconceptions",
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
  const { misconceptions } = spec;
  if (misconceptions === undefined) return;
  if (spec.options && misconceptions.length !== spec.options.length) {
    ctx.addIssue({
      code: "custom",
      path: ["misconceptions"],
      message: "Expected one misconception entry per option",
    });
  }
  // The right answer reveals no misconception (ADR-0042).
  if (spec.correctOption !== undefined && misconceptions[spec.correctOption] != null) {
    ctx.addIssue({
      code: "custom",
      path: ["misconceptions", spec.correctOption],
      message: "The correct option cannot carry a misconception",
    });
  }
}

/** What a question author supplies, before storage metadata is assigned (ADR-0080). */
export const QuestionSpec = z
  .discriminatedUnion("answerType", [freeText, expression, multipleChoice])
  .superRefine(checkSpec);
export type QuestionSpec = z.infer<typeof QuestionSpec>;

/**
 * A numerical answer question (ADR-0099). Kept apart from QuestionSpec until the
 * chat tools and SQLite stores accept it; the queue already stores it.
 */
export const NumericalQuestionSpec = numerical.superRefine(checkSpec);
export type NumericalQuestionSpec = z.infer<typeof NumericalQuestionSpec>;

/** Project the prompt for the tool result and chat log. Hosts can also display arguments. */
export function questionForChat(question: string | QuestionSpec | NumericalQuestionSpec): {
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

export { containsMarkingField } from "./visible.js";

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
const { expectedLatex: _key, ...legacyFields } = Question.shape;
const legacyQuestion = z.looseObject({
  ...legacyFields,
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
