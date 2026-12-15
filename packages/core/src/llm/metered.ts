import type { LlmClient, LlmRequest, LlmResponse } from "./llm.js";

/** Wraps an LlmClient and adds up the tokens it reports, for cost checks. */
export class MeteredLlm implements LlmClient {
  calls = 0;
  inputTokens = 0;
  outputTokens = 0;

  constructor(private readonly inner: LlmClient) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const response = await this.inner.complete(request);
    this.calls++;
    this.inputTokens += response.usage?.inputTokens ?? 0;
    this.outputTokens += response.usage?.outputTokens ?? 0;
    return response;
  }
}
