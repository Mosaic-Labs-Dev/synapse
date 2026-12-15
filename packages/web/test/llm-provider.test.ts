import { describe, expect, it } from "vitest";
import { AnthropicLlm } from "../src/llm-anthropic.js";
import { OpenAiLlm } from "../src/llm-openai.js";
import { llmFromEnv } from "../src/llm-provider.js";

describe("llmFromEnv", () => {
  it("defaults to OpenAI", () => {
    const choice = llmFromEnv({ OPENAI_API_KEY: "test-key" });
    expect(choice.provider).toBe("openai");
    expect(choice.llm).toBeInstanceOf(OpenAiLlm);
  });

  it("uses Anthropic when asked", () => {
    const choice = llmFromEnv({ SYNAPSE_LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-key" });
    expect(choice.llm).toBeInstanceOf(AnthropicLlm);
  });

  it("names the missing key instead of failing", () => {
    const choice = llmFromEnv({ SYNAPSE_LLM_PROVIDER: "anthropic", OPENAI_API_KEY: "test-key" });
    expect(choice.llm).toBeNull();
    expect(choice.missingKey).toBe("ANTHROPIC_API_KEY");
  });

  it("rejects unknown providers", () => {
    expect(() => llmFromEnv({ SYNAPSE_LLM_PROVIDER: "gemini" })).toThrow(/must be one of/);
  });
});
