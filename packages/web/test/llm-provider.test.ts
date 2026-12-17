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

  it("uses the original environment lookup for provider keys", () => {
    // Copying the environment would lose case-insensitive access on Windows.
    const source = new Proxy(
      { openai_api_key: "test-key" },
      { get: (target, key) => Reflect.get(target, String(key).toLowerCase()) },
    );
    expect(llmFromEnv(source).llm).toBeInstanceOf(OpenAiLlm);
  });

  it("uses Anthropic when asked", () => {
    const choice = llmFromEnv({ VANILLA_LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-key" });
    expect(choice.llm).toBeInstanceOf(AnthropicLlm);
  });

  it("respects the provider and model in the supplied environment", () => {
    const choice = llmFromEnv({ VANILLA_LLM_PROVIDER: "anthropic", VANILLA_MODEL: "test-model" });
    expect(choice).toMatchObject({ provider: "anthropic", model: "test-model", llm: null });
  });

  it("names the missing key instead of failing", () => {
    const choice = llmFromEnv({ VANILLA_LLM_PROVIDER: "anthropic", OPENAI_API_KEY: "test-key" });
    expect(choice.llm).toBeNull();
    expect(choice.missingKey).toBe("ANTHROPIC_API_KEY");
  });

  it("rejects unknown providers", () => {
    expect(() => llmFromEnv({ VANILLA_LLM_PROVIDER: "gemini" })).toThrow(
      /VANILLA_LLM_PROVIDER must be one of/,
    );
  });
});
