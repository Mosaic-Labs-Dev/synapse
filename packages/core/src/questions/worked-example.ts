// Worked examples and their faded versions (#99, ADR-0004, ADR-0066).
//
// A worked example is a problem and its solution in steps. A faded version
// hides some steps for the student to work out. Which steps to hide, and when,
// is the fading rule, which is still open (#403); here the caller gives the
// mask. How a hidden step is marked and whether it updates ability are also
// left to that work.

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient, LlmRequest } from "../llm/llm.js";
import type { Item } from "../map/types.js";
import { loadPrompt, promptRef, type PromptRef } from "../prompts/prompts.js";
import { questionSelection } from "./short-answer.js";

// The prompt text is in packages/core/prompts/worked-example.v1.txt.
const PROMPT = loadPrompt("worked-example", 1);

/** The prompt behind a worked example. Store it with the lesson (#595). */
export const WORKED_EXAMPLE_PROMPTS: readonly PromptRef[] = [promptRef(PROMPT)];

const text = z.string().regex(/\S/);

export const WorkedStep = z.strictObject({
  /** What is done in this step and why. */
  explanation: text,
  /** What the step produces: a value or a line of working. */
  result: text,
});
export type WorkedStep = z.infer<typeof WorkedStep>;

/** A full worked example: every step is shown. */
export const WorkedExample = z.strictObject({
  version: z.literal(1),
  format: z.literal("worked-example"),
  itemId: text,
  problem: text,
  // A single step leaves nothing to fade.
  steps: z.array(WorkedStep).min(2),
});
export type WorkedExample = z.infer<typeof WorkedExample>;

/** One step of a faded example: shown in full, or hidden with its key kept private. */
export type FadedStep =
  { hidden: false; explanation: string; result: string } | { hidden: true; key: WorkedStep };

export interface FadedWorkedExample {
  version: 1;
  format: "faded-worked-example";
  itemId: string;
  problem: string;
  steps: FadedStep[];
}

/** The request and reply schema for a worked example of one item. */
export function prepareWorkedExample(item: Item) {
  const { selected } = questionSelection([item]);
  const schema = WorkedExample.refine(
    (example) => example.itemId === item.id,
    "Use the chosen item ID",
  );
  const request: LlmRequest = {
    system: PROMPT.text,
    messages: [{ role: "user", content: JSON.stringify(selected[0]) }],
  };
  return { request, schema, prompts: [...WORKED_EXAMPLE_PROMPTS] };
}

/** Private draft: the full solution. Check it before display, like any lesson. */
export async function generateWorkedExample(llm: LlmClient, item: Item): Promise<WorkedExample> {
  const { request, schema } = prepareWorkedExample(item);
  return completeJson(llm, request, schema);
}

/**
 * Hides the steps marked true in `hide`, one flag per step. The caller's
 * fading rule chooses the mask (#403). Hiding nothing gives the full example
 * in faded form; hiding every step leaves the problem alone.
 */
export function fadeWorkedExample(
  example: WorkedExample,
  hide: readonly boolean[],
): FadedWorkedExample {
  const parsed = WorkedExample.parse(example);
  if (hide.length !== parsed.steps.length) {
    throw new Error(`Expected one hide flag per step (${parsed.steps.length})`);
  }
  return {
    version: 1,
    format: "faded-worked-example",
    itemId: parsed.itemId,
    problem: parsed.problem,
    steps: parsed.steps.map((step, i) =>
      hide[i] ? { hidden: true, key: step } : { hidden: false, ...step },
    ),
  };
}

/** What the student sees: hidden steps keep their position but not their content. */
export function visibleFadedExample(faded: FadedWorkedExample) {
  return {
    problem: faded.problem,
    steps: faded.steps.map((step) =>
      step.hidden
        ? { hidden: true as const }
        : { hidden: false as const, explanation: step.explanation, result: step.result },
    ),
  };
}
