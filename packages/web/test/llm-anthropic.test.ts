import { afterEach, describe, expect, it, vi } from "vitest";
import {
  emptyStudentData,
  FakeLlm,
  loadTunables,
  openDatabase,
  openPractice,
  practiceSnapshot,
  TruncatedReplyError,
  UnsupportedInputError,
} from "@vanilla/core";
import { AnthropicLlm } from "../src/llm-anthropic.js";

// Let the pinned SDK handle the event stream. Replace the transport before
// constructing the client so neither credentials nor a provider are needed.
function fakeStream(
  stopReason: string | null | undefined,
  chunks = ['{"parts":', "[]}"],
  usage: { input_tokens?: number; output_tokens?: number } = {},
) {
  const events = [
    {
      type: "message_start",
      message: {
        role: "assistant",
        content: [],
        usage: usage.input_tokens === undefined ? {} : { input_tokens: usage.input_tokens },
      },
    },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    ...chunks.map((text) => ({
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text },
    })),
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: stopReason },
      usage: usage.output_tokens === undefined ? {} : { output_tokens: usage.output_tokens },
    },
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
    model: "claude-opus-5-5",
  });
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toMatchObject({
    stream: true,
    max_tokens: maxTokens,
    system: "Tag parts",
    messages,
  });
});

it("reports the tokens the provider counted", async () => {
  fakeStream("end_turn", ["ok"], { input_tokens: 12, output_tokens: 3 });
  const llm = new AnthropicLlm("test-key", "some-model");
  await expect(llm.complete({ messages: [] })).resolves.toEqual({
    text: "ok",
    model: "some-model",
    usage: { inputTokens: 12, outputTokens: 3 },
  });
});

it("throws TruncatedReplyError for a reply cut off at the token limit (#831)", async () => {
  fakeStream("max_tokens", ['{"parts":', "[]}"]);
  const llm = new AnthropicLlm("test-key", "some-model");
  await expect(llm.complete({ messages: [] })).rejects.toBeInstanceOf(TruncatedReplyError);
});

it("does not return partial text when the final stream event reports a refusal", async () => {
  fakeStream("refusal");
  const llm = new AnthropicLlm("test-key");
  await expect(llm.complete({ messages: [] })).rejects.toThrow(/declined/);
});

it.each([
  "max_tokens",
  "model_context_window_exceeded",
  "pause_turn",
  "tool_use",
  "stop_sequence",
  "unknown",
  null,
  undefined,
])(
  "keeps the same question open after a valid-looking mark with stop reason %s",
  async (reason) => {
    const data = emptyStudentData("dev");
    data.map.items.push({
      id: "area",
      label: "Area of a rectangle",
      source: { fileName: "lecture.txt", pages: [1] },
      sourceQuote: "A rectangle's area equals the product of the side lengths.",
    });
    const draft = {
      difficulty: 0,
      question: {
        version: 1,
        format: "free-text",
        answerType: "text",
        prompt: "What is the area of a rectangle measuring 2 m by 3 m?",
        itemIds: ["target"],
        rubric: [{ itemId: "target", marks: 1, criteria: "Accept six square metres." }],
      },
    };
    const mark = JSON.stringify({
      parts: [{ itemId: "target", score: 1, markingConfidence: 1, feedback: "Correct." }],
    });
    const tunables = await loadTunables();
    const db = openDatabase(":memory:");
    try {
      const study = (llm: FakeLlm | AnthropicLlm) =>
        openPractice(db, llm, tunables, async () => data, practiceSnapshot(data));
      const start = await study(new FakeLlm([JSON.stringify(draft)]));
      const question = await start.next();
      if (!question.token) throw new Error("Expected a pending question");
      const { token } = question;
      const count = () => db.prepare("SELECT COUNT(*) AS n FROM answers").get()?.n;
      const interrupted = fakeStream(reason, [mark]);
      const first = await study(new AnthropicLlm("test-key"));
      await expect(first.submit(token, "6 m²", 1)).rejects.toThrow();
      expect(interrupted).toHaveBeenCalledOnce();
      expect(count()).toBe(0);

      const completed = fakeStream("end_turn", [mark]);
      const retry = await study(new AnthropicLlm("test-key"));
      expect(await retry.next()).toEqual(question);
      const receipt = await retry.submit(token, "6 m²", 1);
      expect(receipt.score).toBe(1);
      expect(await retry.submit(token, "6 m²", 1)).toEqual(receipt);
      expect(completed).toHaveBeenCalledOnce();
      expect(count()).toBe(1);
    } finally {
      db.close();
    }
  },
);

it.each(["", "   "])("rejects a completed stream without usable text (%j)", async (text) => {
  const fetch = fakeStream("end_turn", [text]);
  await expect(new AnthropicLlm("test-key").complete({ messages: [] })).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
});

describe("images (#721)", () => {
  const photo = { mediaType: "image/png" as const, data: "aGVsbG8=" };

  it("sends a message's images as base64 blocks before its text", async () => {
    const fetch = fakeStream("end_turn");
    const llm = new AnthropicLlm("test-key");
    expect(llm.supportsImages).toBe(true);
    await llm.complete({
      messages: [
        { role: "user", content: "Mark this", images: [photo] },
        { role: "assistant", content: "Plain" },
      ],
    });
    expect(JSON.parse(String(fetch.mock.calls[0]![1].body)).messages).toEqual([
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/png", data: "aGVsbG8=" } },
          { type: "text", text: "Mark this" },
        ],
      },
      { role: "assistant", content: "Plain" },
    ]);
  });

  it("reports a rejected image as unsupported input, without the provider's text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              type: "error",
              error: { type: "invalid_request_error", message: "secret detail" },
            }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    const llm = new AnthropicLlm("test-key");
    const rejected = llm.complete({ messages: [{ role: "user", content: "x", images: [photo] }] });
    await expect(rejected).rejects.toBeInstanceOf(UnsupportedInputError);
    await expect(
      llm.complete({ messages: [{ role: "user", content: "x", images: [photo] }] }),
    ).rejects.toThrow(/^The model did not accept the image\.$/);
    // Without images, a rejected request stays an ordinary provider error.
    await expect(
      llm.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.not.toBeInstanceOf(UnsupportedInputError);
  });
});
