import { afterEach, expect, it, vi } from "vitest";
import { OpenAiLlm } from "../src/llm-openai.js";

// Replace the transport so neither credentials nor a provider are needed.
function fakeResponse(extra: Record<string, unknown>) {
  const body = {
    id: "resp_test",
    object: "response",
    status: "completed",
    model: "reported-model",
    output: [
      {
        type: "message",
        id: "msg_test",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: "ok", annotations: [] }],
      },
    ],
    ...extra,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

it("reports the model and the tokens the provider counted", async () => {
  fakeResponse({ usage: { input_tokens: 20, output_tokens: 5, total_tokens: 25 } });
  const llm = new OpenAiLlm("test-key", "requested-model");
  await expect(llm.complete({ messages: [] })).resolves.toEqual({
    text: "ok",
    model: "reported-model",
    usage: { inputTokens: 20, outputTokens: 5 },
  });
});

it("leaves usage out when the provider reports none", async () => {
  fakeResponse({});
  const llm = new OpenAiLlm("test-key", "requested-model");
  await expect(llm.complete({ messages: [] })).resolves.toEqual({
    text: "ok",
    model: "reported-model",
  });
});
