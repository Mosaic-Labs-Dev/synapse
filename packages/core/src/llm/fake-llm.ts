import type { LlmClient, LlmRequest, LlmResponse } from "./llm.js";

/**
 * A scripted LLM for tests and offline development. Replies come from the
 * list in order; every request is recorded in `requests`. A reply can be plain
 * text or a full response, for tests that need token usage or a model name.
 */
export class FakeLlm implements LlmClient {
  readonly requests: LlmRequest[] = [];

  constructor(private readonly replies: (string | LlmResponse)[] = []) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.requests.push(request);
    const reply = this.replies.shift();
    if (reply === undefined) throw new Error("FakeLlm has no replies left");
    return typeof reply === "string" ? { text: reply } : reply;
  }
}
