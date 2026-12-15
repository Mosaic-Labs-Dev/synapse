// Plugs an OpenAI API key into core's LLM interface, for the web app.
// Uses the Responses API. The student's own key pays (ADR-0016).

import OpenAI from "openai";
import type { LlmClient, LlmRequest, LlmResponse } from "@synapse/core";

/** Used when SYNAPSE_MODEL is not set. OpenAI's flagship model as of 2026-12-15. */
export const DEFAULT_OPENAI_MODEL = "gpt-6.3-astra";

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
    return { text: response.output_text };
  }
}
