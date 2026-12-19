// Plugs an OpenAI API key into core's LLM interface, for the web app.
// Uses the Responses API. The student's own key pays (ADR-0016).

import OpenAI from "openai";
import {
  DEFAULT_MODELS,
  TruncatedReplyError,
  UnsupportedInputError,
  type LlmClient,
  type LlmRequest,
  type LlmResponse,
} from "@vanilla/core";
import type { LlmTransport } from "./llm-transport.js";

/**
 * Used when VANILLA_MODEL is not set. OpenAI's mid-tier model, at $2 and $10 per million
 * input and output tokens (2026-12-15). The flagship, gpt-6.3-astra, cost too much for
 * extraction testing.
 */
export const DEFAULT_OPENAI_MODEL = DEFAULT_MODELS.openai;

export class OpenAiLlm implements LlmClient {
  private readonly client: OpenAI;
  /**
   * Images are sent as data URLs (#721). Which models accept them isn't listed
   * here: a model that refuses an image surfaces as UnsupportedInputError, and
   * photo marking then awards no mark.
   */
  readonly supportsImages = true;

  constructor(
    apiKey: string,
    private readonly model: string = DEFAULT_OPENAI_MODEL,
    options: LlmTransport = {},
  ) {
    this.client = new OpenAI({ apiKey, ...(options.fetch ? { fetch: options.fetch } : {}) });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const hasImages = request.messages.some((m) => m.images?.length);
    let response;
    try {
      response = await this.client.responses.create({
        model: this.model,
        ...(request.system ? { instructions: request.system } : {}),
        // Messages without images are sent exactly as before.
        input: request.messages.map(({ role, content, images }) =>
          images?.length
            ? {
                role,
                content: [
                  // "auto" is the API's documented default detail level.
                  ...images.map((image) => ({
                    type: "input_image" as const,
                    detail: "auto" as const,
                    image_url: `data:${image.mediaType};base64,${image.data}`,
                  })),
                  { type: "input_text" as const, text: content },
                ],
              }
            : { role, content },
        ),
        ...(request.maxTokens ? { max_output_tokens: request.maxTokens } : {}),
      });
    } catch (error) {
      // A rejected request that carried an image: report it without the provider's text.
      if (hasImages && error instanceof OpenAI.BadRequestError) {
        throw new UnsupportedInputError("The model did not accept the image.");
      }
      throw error;
    }
    if (response.status === "incomplete") {
      const reason = response.incomplete_details?.reason ?? "unknown reason";
      throw new TruncatedReplyError(`The model stopped before finishing (${reason}).`);
    }
    const reasoningTokens = response.usage?.output_tokens_details?.reasoning_tokens;
    const usage = response.usage
      ? {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          ...(typeof reasoningTokens === "number" && { reasoningTokens }),
        }
      : undefined;
    return {
      text: response.output_text,
      model: response.model || this.model,
      ...(usage && { usage }),
    };
  }
}
