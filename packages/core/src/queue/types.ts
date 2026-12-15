// The question queue: questions written ahead of time, waiting to be asked.
// In the MCP app the student's AI writes them in batches (ADR-0037).

import { z } from "zod";
import { ItemId } from "../map/types.js";

export const QuestionFormat = z.enum(["multiple-choice", "free-text"]);
export type QuestionFormat = z.infer<typeof QuestionFormat>;

/** One part of a marking rubric. Each part marks exactly one item (ADR-0039). */
export const RubricPart = z.object({
  itemId: ItemId,
  marks: z.number().positive(),
  /** What a full-mark answer to this part contains. */
  criteria: z.string().min(1),
});
export type RubricPart = z.infer<typeof RubricPart>;

export const Question = z.object({
  id: z.string().min(1),
  format: QuestionFormat,
  prompt: z.string().min(1),
  /** The items the question needs: its row of the Q-matrix (ADR-0009). */
  itemIds: z.array(ItemId).min(1),
  /** Options for multiple choice; absent for free text. */
  options: z.array(z.string()).optional(),
  /** Index into `options` of the right answer, for multiple choice. */
  correctOption: z.number().int().nonnegative().optional(),
  rubric: z.array(RubricPart),
  /** LLM estimate of difficulty on the IRT scale (C4); null until estimated. */
  difficulty: z.number().nullable(),
  /** ISO time the question was written. */
  createdAt: z.string().datetime(),
});
export type Question = z.infer<typeof Question>;

/** Questions waiting to be asked, in the order they were added. */
export const QuestionQueue = z.array(Question);
export type QuestionQueue = z.infer<typeof QuestionQueue>;
