// Size of the requests each step sends to a model, for the token estimates in
// #323 and #324 (C65). It counts characters, not tokens: providers and models
// tokenise the same text differently, so tokens come only from a provider's
// usage fields. Nothing here leaves the machine (ADR-0068).

import type { LlmClient, LlmRequest, LlmUsage } from "./llm.js";

/** What one model call sent and got back. */
export type FootprintEntry = {
  step: string;
  /** Characters of the system prompt: the fixed cost of the step. */
  systemChars: number;
  /** Characters of every message, including earlier turns such as a correction request. */
  messageChars: number;
  /** Images attached to the messages. Their token cost depends on size and model. */
  images: number;
  /** Characters of the reply text, or null when the call failed. */
  replyChars: number | null;
  /** Tokens the provider reported, when it did. */
  usage: LlmUsage | undefined;
};

/** The characters and images one request carries. */
export function requestFootprint(
  request: LlmRequest,
): Pick<FootprintEntry, "systemChars" | "messageChars" | "images"> {
  let messageChars = 0;
  let images = 0;
  for (const message of request.messages) {
    messageChars += message.content.length;
    images += message.images?.length ?? 0;
  }
  return { systemChars: request.system?.length ?? 0, messageChars, images };
}

export type StepFootprint = {
  step: string;
  calls: number;
  /** Calls that threw. A failed call can still be billed, so it stays in the count. */
  failed: number;
  systemChars: number;
  messageChars: number;
  images: number;
  replyChars: number;
};

/** Records every call made through the clients it hands out, including failed ones. */
export class FootprintLog {
  readonly entries: FootprintEntry[] = [];

  /** A client that records each request under `step`. Retries are separate calls. */
  forStep(step: string, llm: LlmClient): LlmClient {
    return {
      ...(llm.supportsImages !== undefined && { supportsImages: llm.supportsImages }),
      complete: async (request) => {
        const sent = requestFootprint(request);
        try {
          const response = await llm.complete(request);
          this.entries.push({
            step,
            ...sent,
            replyChars: response.text.length,
            usage: response.usage,
          });
          return response;
        } catch (error) {
          this.entries.push({ step, ...sent, replyChars: null, usage: undefined });
          throw error;
        }
      },
    };
  }

  /** Totals per step, in the order each step first appears. */
  bySteps(): StepFootprint[] {
    const steps = new Map<string, StepFootprint>();
    for (const entry of this.entries) {
      const total = steps.get(entry.step) ?? {
        step: entry.step,
        calls: 0,
        failed: 0,
        systemChars: 0,
        messageChars: 0,
        images: 0,
        replyChars: 0,
      };
      total.calls += 1;
      if (entry.replyChars === null) total.failed += 1;
      else total.replyChars += entry.replyChars;
      total.systemChars += entry.systemChars;
      total.messageChars += entry.messageChars;
      total.images += entry.images;
      steps.set(entry.step, total);
    }
    return [...steps.values()];
  }
}
