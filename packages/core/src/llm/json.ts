// Asking a model for JSON and checking it in code ("the LLM extracts, code
// validates", ADR-0009). Works with any LlmClient.

import type { z } from "zod";
import type { LlmClient, LlmRequest } from "./llm.js";

type ReplyCheck = "json" | "schema";

/** Customize only this call's final validation error. Client failures pass through. */
export type InvalidReply = (check: ReplyCheck) => Error;

/** Thrown when the model's reply still isn't valid after the retry. */
export class LlmOutputError extends Error {
  constructor(
    message: string,
    readonly reply: string,
    readonly failure?: ReplyCheck,
  ) {
    super(message);
    this.name = "LlmOutputError";
  }
}

/** Pulls the JSON out of a reply, allowing for a ```json fence around it. */
export function extractJson(reply: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(reply);
  return parseUniqueJson((fenced ? fenced[1]! : reply).trim());
}

/**
 * Sends the request, parses the reply as JSON and validates it with `schema`.
 * If that fails, tells the model what was wrong and tries once more.
 * Set wholeReply to reject prose and competing blocks around a result.
 */
export async function completeJson<T>(
  llm: LlmClient,
  request: LlmRequest,
  schema: z.ZodType<T>,
  options: { wholeReply?: boolean; invalidReply?: InvalidReply } = {},
): Promise<T> {
  let messages = request.messages;
  let lastReply = "";
  let lastProblem = "";
  let failure: LlmOutputError["failure"];
  for (let attempt = 0; attempt < 2; attempt++) {
    const { text } = await llm.complete({ ...request, messages });
    lastReply = text;
    let parsed: unknown;
    try {
      parsed = extractJson(options.wholeReply ? unwrapWholeReply(text) : text);
    } catch {
      failure = "json";
      lastProblem = "The reply was not valid JSON.";
      messages = retryMessages(request, text, lastProblem);
      continue;
    }
    const result = schema.safeParse(parsed);
    if (result.success) return result.data;
    failure = "schema";
    lastProblem = `The JSON did not match the required shape: ${result.error.message}`;
    messages = retryMessages(request, text, lastProblem);
  }
  if (failure && options.invalidReply) throw options.invalidReply(failure);
  throw new LlmOutputError(lastProblem, lastReply, failure);
}

export function extractWholeJson(reply: string): unknown {
  return extractJson(unwrapWholeReply(reply));
}

function unwrapWholeReply(reply: string): string {
  const text = reply.trim();
  // Remove only an outer wrapper. Multiple blocks leave invalid JSON between the fences.
  const json = /^```(?:json)?([\s\S]*)```$/.exec(text)?.[1]?.trim() ?? text;
  if (!json.includes("```")) return json;

  // Any remaining fences must be inside JSON strings. Validate before escaping
  // backticks so extractJson cannot select an example inside a field. Avoid
  // reserialising the value, which would discard duplicate keys before extraction.
  JSON.parse(json);
  return json.replaceAll("`", "\\u0060");
}

function retryMessages(request: LlmRequest, reply: string, problem: string) {
  return [
    ...request.messages,
    { role: "assistant" as const, content: reply },
    { role: "user" as const, content: `${problem} Reply again with only the corrected JSON.` },
  ];
}

// JSON.parse overwrites earlier values before a reviver or schema can see them.
// Track one set per open object. Only a string followed by a colon is a key.
function parseUniqueJson(text: string): unknown {
  const objects: Set<string>[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") objects.push(new Set());
    else if (text[i] === "}") objects.pop();
    else if (text[i] === '"') {
      const start = i;
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === "\\") i++;
      }
      const end = i + 1;
      while (/\s/.test(text[i + 1] ?? "")) i++;
      const keys = objects.at(-1);
      if (!keys || text[i + 1] !== ":") continue;

      // Decode escapes so "itemId" and "item\u0049d" compare equal.
      const key: string = JSON.parse(text.slice(start, end));
      if (keys.has(key)) throw new SyntaxError("Duplicate JSON object key");
      keys.add(key);
    }
  }
  return JSON.parse(text);
}
