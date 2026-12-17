import { QuestionSpec } from "../queue/types.js";
import { markingResultSchema, type MarkingResult } from "./result.js";

/**
 * Compare a zero-based selection with the key, irrespective of the learner's
 * confidence. Invalid input or ambiguous credit throws without awarding a mark.
 */
export function markChoice(question: QuestionSpec, selectedOption: number): MarkingResult {
  const spec = QuestionSpec.parse(question);
  if (spec.format !== "multiple-choice") {
    throw new Error("Expected a multiple-choice question");
  }
  // A v1 key cannot tell us which parts a distractor gets right (ADR-0084).
  if (spec.itemIds.length !== 1) {
    throw new Error("Choice marking requires exactly one tested item");
  }
  if (
    !Number.isInteger(selectedOption) ||
    selectedOption < 0 ||
    selectedOption >= spec.options.length
  ) {
    throw new RangeError("Expected a zero-based index into the options");
  }

  const correct = selectedOption === spec.correctOption;
  // A labelled distractor records the misconception it stands for (ADR-0042).
  const misconception = correct ? undefined : (spec.misconceptions?.[selectedOption] ?? undefined);
  return markingResultSchema(spec).parse({
    parts: [
      {
        itemId: spec.itemIds[0],
        score: correct ? 1 : 0,
        markingConfidence: 1, // Certainty in the key comparison only (A14).
        feedback: correct ? "Correct." : "Incorrect.",
        ...(misconception === undefined ? {} : { misconception }),
      },
    ],
  });
}
