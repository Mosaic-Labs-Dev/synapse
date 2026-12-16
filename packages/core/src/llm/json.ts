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

// A raw JSON value can itself contain a fenced example. Once a leading
// label like [Result] or "Answer" ends, any remaining prefix is prose.
function startsInsideValue(text: string, opening: number): boolean {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < opening; i++) {
    const c = text[i];
    if (inString && c === "\\") i++;
    else if (c === '"') inString = !inString;
    else if (!inString && (c === "{" || c === "[")) depth++;
    else if (!inString && (c === "}" || c === "]")) depth--;
    if (!inString && depth === 0) return false;
  }
  return inString || depth > 0;
}

// Only track quote state within the block. Prose can contain inch marks.
function closingFence(text: string, start: number): number {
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
  const text = reply.trim();
  const opening = text.indexOf(fence);
  if (opening < 0 || startsInsideValue(text, opening)) return JSON.parse(text);

  // Only the first block is the answer, even if a later example parses.
  const start = opening + fence.length;
  const end = closingFence(text, start);
  if (end < 0) throw new SyntaxError("Unclosed JSON code fence");
  return JSON.parse(text.slice(start, end).replace(/^json/, "").trim());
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
