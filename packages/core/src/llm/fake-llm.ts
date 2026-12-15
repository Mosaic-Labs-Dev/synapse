import type { LlmClient, LlmRequest, LlmResponse } from "./llm.js";

/**
 * A scripted LLM for tests and offline development. Replies come from the
 * list in order; every request is recorded in `requests`.
 */
export class FakeLlm implements LlmClient {
  readonly requests: LlmRequest[] = [];

  constructor(private readonly replies: string[] = []) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.requests.push(request);
    const text = this.replies.shift();
    if (text === undefined) throw new Error("FakeLlm has no replies left");
    return { text };
  }
}
