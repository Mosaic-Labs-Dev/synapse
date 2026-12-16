// Picks the LLM provider for the web app from environment settings.
//
//   VANILLA_LLM_PROVIDER  openai or anthropic (default: openai)
//   OPENAI_API_KEY / ANTHROPIC_API_KEY  the key for that provider
//   VANILLA_MODEL         optional model override

import type { LlmClient } from "@vanilla/core";
import { vanillaEnvironment } from "@vanilla/core/compatibility";
import { AnthropicLlm, DEFAULT_ANTHROPIC_MODEL } from "./llm-anthropic.js";
import { DEFAULT_OPENAI_MODEL, OpenAiLlm } from "./llm-openai.js";

export const PROVIDERS = ["openai", "anthropic"] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface ProviderChoice {
  provider: Provider;
  /** Null when the provider's key is not set; the app runs without LLM features. */
  llm: LlmClient | null;
  /** Which variable to set when `llm` is null. */
  missingKey?: string;
  /** The model in use, for caches and logs. */
  model: string;
}

export function llmFromEnv(source: NodeJS.ProcessEnv = process.env): ProviderChoice {
  const env = vanillaEnvironment(source);
  const provider = (env.VANILLA_LLM_PROVIDER || "openai") as Provider;
  if (!PROVIDERS.includes(provider)) {
    throw new Error(
      `VANILLA_LLM_PROVIDER must be one of ${PROVIDERS.join(", ")}, not "${provider}"`,
    );
  }
  const model = env.VANILLA_MODEL || undefined;

  if (provider === "openai") {
    const key = source.OPENAI_API_KEY;
    const name = model ?? DEFAULT_OPENAI_MODEL;
    return key
      ? { provider, model: name, llm: new OpenAiLlm(key, name) }
      : { provider, model: name, llm: null, missingKey: "OPENAI_API_KEY" };
  }
  const key = source.ANTHROPIC_API_KEY;
  const name = model ?? DEFAULT_ANTHROPIC_MODEL;
  return key
    ? { provider, model: name, llm: new AnthropicLlm(key, name) }
    : { provider, model: name, llm: null, missingKey: "ANTHROPIC_API_KEY" };
}
