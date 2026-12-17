import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient, LlmRequest } from "../llm/llm.js";
import { Item } from "../map/types.js";
import { QuestionSpec } from "../queue/types.js";
import { loadPrompt, promptRef, type PromptRef } from "../prompts/prompts.js";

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
export function prepareShortAnswer(items: readonly Item[]) {
  const { selected, schema } = questionSelection(items);
  const draft = schema.refine(
    (q) => q.answerType === "text",
    "Expected a free-text question with a text answer",
  );
  const request: LlmRequest = {
    system: PROMPT.text,
    messages: [{ role: "user", content: JSON.stringify(selected) }],
  };
  return { request, schema: draft, prompts: [...SHORT_ANSWER_PROMPTS] };
}

/** Private draft only (ADR-0027). Use generateCheckedShortAnswer before display. */
export async function generateShortAnswer(
  llm: LlmClient,
  items: readonly Item[],
): Promise<Extract<QuestionSpec, { answerType: "text" }>> {
  const { request, schema } = prepareShortAnswer(items);
  return completeJson(llm, request, schema);
}
