// Mark an answer in code when the question type allows it (#744): a
// multiple-choice pick against the key, or a numerical answer against each
// part's rule. Anything else goes to the model marker.

import { QuestionSpec } from "../queue/types.js";
import { markChoice } from "./choice.js";
import { markNumerical } from "./numerical.js";
import type { MarkingResult } from "./result.js";

/** What the learner gave: the answer as written and, for a choice, the option picked. */
export type CodeAnswer = {
  response: string;
  /** Zero-based index of the picked option, for a multiple-choice question. */
  selectedOption?: number;
};

export type CodeMarkingOutcome =
  { status: "marked"; result: MarkingResult } | { status: "not-auto-markable"; reason: string };

/**
 * Mark in code, or say why code cannot. A `not-auto-markable` outcome carries
 * no score: the caller uses the model marker. An invalid option index throws.
 */
export function markInCode(question: QuestionSpec, answer: CodeAnswer): CodeMarkingOutcome {
  const spec = QuestionSpec.parse(question);
  if (spec.format === "multiple-choice") {
    if (answer.selectedOption === undefined) {
      return { status: "not-auto-markable", reason: "No selected option was given" };
    }
    // A v1 key cannot tell which parts a distractor gets right (ADR-0084).
    if (spec.itemIds.length !== 1) {
      return {
        status: "not-auto-markable",
        reason: "Choice marking needs exactly one tested item",
      };
    }
    return { status: "marked", result: markChoice(spec, answer.selectedOption) };
  }
  if (answer.selectedOption !== undefined) {
    throw new Error("Only a multiple-choice question takes a selected option");
  }
  if (spec.answerType === "numerical") return markNumerical(spec, answer.response);
  return {
    status: "not-auto-markable",
    reason: "Code marks only multiple-choice and numerical answers",
  };
}
