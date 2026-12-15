// Plugs an Anthropic API key into core's LLM interface, for the web app.
// The student's own key pays (ADR-0016).

import Anthropic from "@anthropic-ai/sdk";
import type { LlmClient, LlmRequest, LlmResponse } from "@synapse/core";

/** Used when SYNAPSE_MODEL is not set. */
export const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-5";

export class AnthropicLlm implements LlmClient {
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string = DEFAULT_ANTHROPIC_MODEL,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: request.maxTokens ?? 16000,
      ...(request.system ? { system: request.system } : {}),
      messages: request.messages,
    });
    if (response.stop_reason === "refusal") {
      throw new Error("The model declined this request.");
    }
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("");
    return {
      text,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
    };
  }
}
