// Plugs an OpenAI API key into core's LLM interface, for the web app.
// Uses the Responses API. The student's own key pays (ADR-0016).

import OpenAI from "openai";
import type { LlmClient, LlmRequest, LlmResponse } from "@vanilla/core";

/**
 * Used when VANILLA_MODEL is not set. OpenAI's mid-tier model, at $2 and $10 per million
 * input and output tokens (2026-12-15). The flagship, gpt-6.3-astra, cost too much for
 * extraction testing.
 */
export const DEFAULT_OPENAI_MODEL = "gpt-6.2-sol";

export class OpenAiLlm implements LlmClient {
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    private readonly model: string = DEFAULT_OPENAI_MODEL,
  ) {
    this.client = new OpenAI({ apiKey });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const response = await this.client.responses.create({
      model: this.model,
      ...(request.system ? { instructions: request.system } : {}),
      input: request.messages,
      ...(request.maxTokens ? { max_output_tokens: request.maxTokens } : {}),
    });
    if (response.status === "incomplete") {
      const reason = response.incomplete_details?.reason ?? "unknown reason";
      throw new Error(`The model stopped before finishing (${reason}).`);
    }
    const usage = response.usage
      ? { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens }
      : undefined;
    return {
      text: response.output_text,
      model: response.model || this.model,
      ...(usage && { usage }),
    };
  }
}
