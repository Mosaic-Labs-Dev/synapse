import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient, LlmRequest } from "../llm/llm.js";
import { Item } from "../map/types.js";
import { QuestionSpec } from "../queue/types.js";
import { loadPrompt, promptRef, type PromptRef } from "../prompts/prompts.js";
import type { StyleExample } from "./style-examples.js";

// Keep file paths, upload metadata and unrelated fields out of the request.
const selectedItem = z.object({
  id: Item.shape.id.regex(/\S/),
  label: Item.shape.label.regex(/\S/),
  subtopic: Item.shape.subtopic,
  sourceQuote: Item.shape.sourceQuote,
  exampleQuestion: Item.shape.exampleQuestion,
});

// The prompt text is in packages/core/prompts/short-answer.v1.txt.
const PROMPT = loadPrompt("short-answer", 1);

/** The prompt behind a short-answer question. Store it with the question (#595). */
export const SHORT_ANSWER_PROMPTS: readonly PromptRef[] = [promptRef(PROMPT)];

// Added after the main prompt when style examples are given (#158).
const STYLE_PROMPT = loadPrompt("style-examples", 1);

/** The style-example instructions, for generators with their own main prompt. */
export const STYLE_EXAMPLES_INSTRUCTIONS: string = STYLE_PROMPT.text;

export interface ShortAnswerOptions {
  /**
   * Past-paper parts to match in style. Choose them with pickStyleExamples,
   * which withholds reserved and unresolved papers (ADR-0044).
   */
  styleExamples?: readonly StyleExample[];
}

/** Take the same private snapshot for drafting and content review. */
export function questionSelection(items: readonly Item[]) {
  const selected = selectedItem.array().nonempty().parse(items);
  const ids = new Set(selected.map((item) => item.id));
  if (ids.size !== selected.length) throw new Error("Expected distinct chosen item IDs");

  // QuestionSpec already checks for duplicates and one rubric part per ID (ADR-0039).
  // It cannot tell when a valid reply substituted a different set of items.
  const schema = QuestionSpec.refine(
    ({ itemIds }) => itemIds.length === ids.size && itemIds.every((id) => ids.has(id)),
    "Use exactly the chosen item IDs",
  );
  return { selected, schema };
}

/** Share the same prompt and selection checks with a lesson's worded question. */
export function prepareShortAnswer(items: readonly Item[], options: ShortAnswerOptions = {}) {
  const { selected, schema } = questionSelection(items);
  const examples = options.styleExamples ?? [];
  const draft = schema.refine(
    (q) => q.answerType === "text",
    "Expected a free-text question with a text answer",
  );
  if (examples.length === 0) {
    const request: LlmRequest = {
      system: PROMPT.text,
      messages: [{ role: "user", content: JSON.stringify(selected) }],
    };
    return { request, schema: draft, prompts: [...SHORT_ANSWER_PROMPTS] };
  }
  // Only the text goes to the model; paper and part IDs stay with the caller.
  const request: LlmRequest = {
    system: `${PROMPT.text}\n\n${STYLE_PROMPT.text}`,
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          items: selected,
          styleExamples: examples.map(({ text }) => text),
        }),
      },
    ],
  };
  return { request, schema: draft, prompts: [...SHORT_ANSWER_PROMPTS, promptRef(STYLE_PROMPT)] };
}

/** Private draft only (ADR-0027). Use generateCheckedShortAnswer before display. */
export async function generateShortAnswer(
  llm: LlmClient,
  items: readonly Item[],
  options: ShortAnswerOptions = {},
): Promise<Extract<QuestionSpec, { answerType: "text" }>> {
  const { request, schema } = prepareShortAnswer(items, options);
  return completeJson(llm, request, schema);
}
