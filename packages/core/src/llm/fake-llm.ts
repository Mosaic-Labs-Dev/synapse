import { UnsupportedInputError, type LlmClient, type LlmRequest, type LlmResponse } from "./llm.js";

/**
 * A scripted LLM for tests and offline development. Replies come from the
 * list in order; every request is recorded in `requests`. A reply can be plain
 * text or a full response, for tests that need token usage or a model name.
 * Images are recorded with the request. Without `supportsImages`, a request
 * that carries an image fails with UnsupportedInputError, as a text-only
 * model would.
 */
export class FakeLlm implements LlmClient {
  readonly requests: LlmRequest[] = [];

  readonly supportsImages: boolean;

  constructor(
    private readonly replies: (string | LlmResponse)[] = [],
    options: { supportsImages?: boolean } = {},
  ) {
    this.supportsImages = options.supportsImages ?? false;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.requests.push(request);
    if (!this.supportsImages && request.messages.some((m) => m.images?.length)) {
      throw new UnsupportedInputError("This model does not accept image input");
    }
    const reply = this.replies.shift();
    if (reply === undefined) throw new Error("FakeLlm has no replies left");
    return typeof reply === "string" ? { text: reply } : reply;
  }
}
