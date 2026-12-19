import { afterEach, describe, expect, it, vi } from "vitest";
import { TruncatedReplyError, UnsupportedInputError } from "@vanilla/core";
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

it("reports reasoning tokens apart when the provider counts them (#831)", async () => {
  fakeResponse({
    usage: {
      input_tokens: 20,
      output_tokens: 15,
      total_tokens: 35,
      output_tokens_details: { reasoning_tokens: 10 },
    },
  });
  const llm = new OpenAiLlm("test-key", "requested-model");
  await expect(llm.complete({ messages: [] })).resolves.toMatchObject({
    usage: { inputTokens: 20, outputTokens: 15, reasoningTokens: 10 },
  });
});

it("throws TruncatedReplyError for a cut-off reply, so evaluation counts it", async () => {
  fakeResponse({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" } });
  const llm = new OpenAiLlm("test-key", "requested-model");
  await expect(llm.complete({ messages: [] })).rejects.toBeInstanceOf(TruncatedReplyError);
});

it("leaves usage out when the provider reports none", async () => {
  fakeResponse({});
  const llm = new OpenAiLlm("test-key", "requested-model");
  await expect(llm.complete({ messages: [] })).resolves.toEqual({
    text: "ok",
    model: "reported-model",
  });
});

describe("images (#721)", () => {
  const photo = { mediaType: "image/jpeg" as const, data: "aGVsbG8=" };

  it("sends a message's images as data URLs before its text, and plain messages as before", async () => {
    fakeResponse({});
    const llm = new OpenAiLlm("test-key");
    expect(llm.supportsImages).toBe(true);
    await llm.complete({
      messages: [
        { role: "user", content: "Mark this", images: [photo] },
        { role: "user", content: "Plain" },
      ],
    });
    const fetch = globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } };
    expect(JSON.parse(String(fetch.mock.calls[0]![1].body)).input).toEqual([
      {
        role: "user",
        content: [
          { type: "input_image", detail: "auto", image_url: "data:image/jpeg;base64,aGVsbG8=" },
          { type: "input_text", text: "Mark this" },
        ],
      },
      { role: "user", content: "Plain" },
    ]);
  });

  it("reports a rejected image as unsupported input", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { message: "secret detail", type: "invalid" } }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const llm = new OpenAiLlm("test-key");
    const rejected = llm.complete({ messages: [{ role: "user", content: "x", images: [photo] }] });
    await expect(rejected).rejects.toBeInstanceOf(UnsupportedInputError);
    await expect(
      llm.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.not.toBeInstanceOf(UnsupportedInputError);
  });
});
