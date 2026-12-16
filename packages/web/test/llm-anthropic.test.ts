import { afterEach, expect, it, vi } from "vitest";
import { AnthropicLlm } from "../src/llm-anthropic.js";

// Let the pinned SDK handle the event stream. Replace the transport before
// constructing the client so neither credentials nor a provider are needed.
function fakeStream(stopReason: "end_turn" | "refusal") {
  const events = [
    { type: "message_start", message: { role: "assistant", content: [], usage: {} } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    ...['{"parts":', "[]}"].map((text) => ({
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text },
    })),
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason }, usage: {} },
    { type: "message_stop" },
  ];
  const body = events
    .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join("");
  const fetch = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

// Existing budgets for tagging a past paper and extracting a lecture.
it.each([32000, 64000])("streams the requested output budget of %i tokens", async (maxTokens) => {
  const fetch = fakeStream("end_turn");
  const llm = new AnthropicLlm("test-key");
  const messages = [{ role: "user" as const, content: "Synthetic course" }];
  await expect(llm.complete({ messages, system: "Tag parts", maxTokens })).resolves.toEqual({
    text: '{"parts":[]}',
  });
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toMatchObject({
    stream: true,
    max_tokens: maxTokens,
    system: "Tag parts",
    messages,
  });
});

it("does not return partial text when the final stream event reports a refusal", async () => {
  fakeStream("refusal");
  const llm = new AnthropicLlm("test-key");
  await expect(llm.complete({ messages: [] })).rejects.toThrow(/declined/);
});
