// Picks the LLM provider for the web app from environment settings.
//
//   SYNAPSE_LLM_PROVIDER  openai or anthropic (default: openai)
//   OPENAI_API_KEY / ANTHROPIC_API_KEY  the key for that provider
//   SYNAPSE_MODEL         optional model override

import type { LlmClient } from "@synapse/core";
import { AnthropicLlm } from "./llm-anthropic.js";
import { OpenAiLlm } from "./llm-openai.js";

export const PROVIDERS = ["openai", "anthropic"] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface ProviderChoice {
  provider: Provider;
  /** Null when the provider's key is not set; the app runs without LLM features. */
  llm: LlmClient | null;
  /** Which variable to set when `llm` is null. */
  missingKey?: string;
}

export function llmFromEnv(env: NodeJS.ProcessEnv = process.env): ProviderChoice {
  const provider = (env.SYNAPSE_LLM_PROVIDER || "openai") as Provider;
  if (!PROVIDERS.includes(provider)) {
    throw new Error(
      `SYNAPSE_LLM_PROVIDER must be one of ${PROVIDERS.join(", ")}, not "${provider}"`,
    );
  }
  const model = env.SYNAPSE_MODEL || undefined;

  if (provider === "openai") {
    const key = env.OPENAI_API_KEY;
    return key
      ? { provider, llm: new OpenAiLlm(key, model) }
      : { provider, llm: null, missingKey: "OPENAI_API_KEY" };
  }
  const key = env.ANTHROPIC_API_KEY;
  return key
    ? { provider, llm: new AnthropicLlm(key, model) }
    : { provider, llm: null, missingKey: "ANTHROPIC_API_KEY" };
}
