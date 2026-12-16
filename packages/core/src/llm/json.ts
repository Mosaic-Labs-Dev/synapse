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

/** Pulls the JSON out of a reply, allowing for a ```json fence around it. */
export function extractJson(reply: string): unknown {
  const text = reply.trim();
  // A raw object, array or string can contain its own fenced examples.
  if (text.startsWith("{") || text.startsWith("[") || text.startsWith('"')) {
    return JSON.parse(text);
  }

  const opening = /```(?:json)?/.exec(text);
  if (!opening) return JSON.parse(text);

  // Locate the end of the first block outside JSON strings. Leave syntax
  // validation to JSON.parse, even if a later example would parse cleanly.
  const start = opening.index + opening[0].length;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    if (inString && text[i] === "\\") i++;
    else if (text[i] === '"') inString = !inString;
    else if (!inString && text.startsWith("```", i)) return JSON.parse(text.slice(start, i).trim());
  }
  throw new SyntaxError("Unclosed JSON code fence");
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
