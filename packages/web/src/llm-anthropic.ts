// Plugs an Anthropic API key into core's LLM interface, for the web app.
// The student's own key pays (ADR-0016).

import Anthropic from "@anthropic-ai/sdk";
import {
  DEFAULT_MODELS,
  TruncatedReplyError,
  UnsupportedInputError,
  type LlmClient,
  type LlmRequest,
  type LlmResponse,
} from "@vanilla/core";
import type { LlmTransport } from "./llm-transport.js";

/** Used when VANILLA_MODEL is not set. */
export const DEFAULT_ANTHROPIC_MODEL = DEFAULT_MODELS.anthropic;

export class AnthropicLlm implements LlmClient {
  private readonly client: Anthropic;
  /**
   * Images are sent as base64 blocks (#721). Which models accept them isn't
   * listed here: a model that refuses an image surfaces as UnsupportedInputError,
   * and photo marking then awards no mark.
   */
  readonly supportsImages = true;

  constructor(
    apiKey: string,
    private readonly model: string = DEFAULT_ANTHROPIC_MODEL,
    options: LlmTransport = {},
  ) {
    this.client = new Anthropic({ apiKey, ...(options.fetch ? { fetch: options.fetch } : {}) });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    // The SDK requires streaming for the existing lecture and paper budgets.
    const hasImages = request.messages.some((m) => m.images?.length);
    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: request.maxTokens ?? 16000,
      ...(request.system ? { system: request.system } : {}),
      // Messages without images are sent exactly as before.
      messages: request.messages.map(({ role, content, images }) =>
        images?.length
          ? {
              role,
              content: [
                ...images.map((image) => ({
                  type: "image" as const,
                  source: {
                    type: "base64" as const,
                    media_type: image.mediaType,
                    data: image.data,
                  },
                })),
                { type: "text" as const, text: content },
              ],
            }
          : { role, content },
      ),
    });
    let response;
    try {
      response = await stream.finalMessage();
    } catch (error) {
      // A rejected request that carried an image: report it without the provider's text.
      if (hasImages && error instanceof Anthropic.BadRequestError) {
        throw new UnsupportedInputError("The model did not accept the image.");
      }
      throw error;
    }
    if (response.stop_reason === "refusal") {
      throw new Error("The model declined this request.");
    }
    // A closed stream can contain parseable JSON even after a cutoff.
    // This client requests neither tools nor custom stop sequences.
    if (response.stop_reason !== "end_turn") {
      throw new TruncatedReplyError("The model stopped before finishing. Try again.");
    }
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("");
    if (!text.trim()) throw new Error("The model returned no text. Try again.");
    const { input_tokens: inputTokens, output_tokens: outputTokens } = response.usage ?? {};
    const usage =
      typeof inputTokens === "number" && typeof outputTokens === "number"
        ? { inputTokens, outputTokens }
        : undefined;
    return { text, model: response.model || this.model, ...(usage && { usage }) };
  }
}
