// Plugs an Anthropic API key into core's LLM interface, for the web app.
// The student's own key pays (ADR-0016).

import Anthropic from "@anthropic-ai/sdk";
import type { LlmClient, LlmRequest, LlmResponse } from "@vanilla/core";

/** Used when VANILLA_MODEL is not set. */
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
    // The SDK requires streaming for the existing lecture and paper budgets.
    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: request.maxTokens ?? 16000,
      ...(request.system ? { system: request.system } : {}),
      messages: request.messages,
    });
    const response = await stream.finalMessage();
    if (response.stop_reason === "refusal") {
      throw new Error("The model declined this request.");
    }
    // A closed stream can contain parseable JSON even after a cutoff.
    // This client requests neither tools nor custom stop sequences.
    if (response.stop_reason !== "end_turn") {
      throw new Error("The model stopped before finishing. Try again.");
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
