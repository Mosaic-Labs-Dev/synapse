// Asking a model for JSON and checking it in code ("the LLM extracts, code
// validates", ADR-0009). Works with any LlmClient.

import type { z } from "zod";
import type { LlmClient, LlmRequest } from "./llm.js";

/** Thrown when the model's reply still isn't valid after the retry. */
export class LlmOutputError extends Error {
  constructor(
    message: string,
    readonly reply: string,
  ) {
    super(message);
    this.name = "LlmOutputError";
  }
}

const fence = "```";

// Ignore backticks in a quoted field, both in plain JSON and inside a block.
function nextFence(text: string, start: number): number {
  let inString = false;
  for (let i = start; i < text.length; i++) {
    if (inString && text[i] === "\\") i++;
    else if (text[i] === '"') inString = !inString;
    else if (!inString && text.startsWith(fence, i)) return i;
  }
  return -1;
}

/** Pulls the JSON out of a reply, allowing for a ```json fence around it. */
export function extractJson(reply: string): unknown {
  const opening = nextFence(reply, 0);
  if (opening < 0) return JSON.parse(reply.trim());

  // Only the first block is the answer, even if a later example parses.
  const start = opening + fence.length;
  const end = nextFence(reply, start);
  if (end < 0) throw new SyntaxError("Unclosed JSON code fence");
  return JSON.parse(reply.slice(start, end).replace(/^json/, "").trim());
}

/**
 * Sends the request, parses the reply as JSON and validates it with `schema`.
 * If that fails, tells the model what was wrong and tries once more.
 */
export async function completeJson<T>(
  llm: LlmClient,
  request: LlmRequest,
  schema: z.ZodType<T>,
): Promise<T> {
  let messages = request.messages;
  let lastReply = "";
  let lastProblem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const { text } = await llm.complete({ ...request, messages });
    lastReply = text;
    let parsed: unknown;
    try {
      parsed = extractJson(text);
    } catch {
      lastProblem = "The reply was not valid JSON.";
      messages = retryMessages(request, text, lastProblem);
      continue;
    }
    const result = schema.safeParse(parsed);
    if (result.success) return result.data;
    lastProblem = `The JSON did not match the required shape: ${result.error.message}`;
    messages = retryMessages(request, text, lastProblem);
  }
  throw new LlmOutputError(lastProblem, lastReply);
}

function retryMessages(request: LlmRequest, reply: string, problem: string) {
  return [
    ...request.messages,
    { role: "assistant" as const, content: reply },
    { role: "user" as const, content: `${problem} Reply again with only the corrected JSON.` },
  ];
}
