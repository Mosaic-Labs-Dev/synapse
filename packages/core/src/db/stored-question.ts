// The write takes authored content and the queue's C4 estimate separately.
// A history read needs only the subset consumed by the IRT model (ADR-0093).
import { z } from "zod";
import type { IrtQuestion } from "../model/irt.js";
import { Question, QuestionSpec, questionForChat } from "../queue/types.js";

export const generatedQuestion = z
  .strictObject({ spec: QuestionSpec, difficulty: Question.shape.difficulty })
  .transform(({ spec, difficulty }) => ({
    format: spec.format,
    prompt: questionForChat(spec).prompt,
    difficulty,
    options: spec.format === "multiple-choice" ? JSON.stringify(spec.options) : null,
    rubric: spec.rubric,
  }));

export type QuestionRow = { format: string; difficulty: number | null; options: string | null };

export function questionForModel(id: string, row: QuestionRow): IrtQuestion {
  const format = Question.shape.format.parse(row.format);
  const difficulty = Question.shape.difficulty.parse(row.difficulty);
  if (row.options === null) return { id, format, difficulty };

  // Invalid JSON or an invalid array must not silently yield a zero guessing floor.
  const options = Question.shape.options.unwrap().parse(JSON.parse(row.options));
  // The full spec checks distinctness across fields. This projection has no answer key.
  if (new Set(options.map((value) => value.trim())).size !== options.length) {
    throw new Error("Expected distinct stored options");
  }
  return { id, format, difficulty, options };
}
