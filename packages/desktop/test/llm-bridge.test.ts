import { FakeLlm, UnsupportedInputError, type LlmClient } from "@vanilla/core";
import { describe, expect, it } from "vitest";
import {
  LLM_FAILED,
  RemoteLlm,
  serveLlmMessage,
  type LlmRequestMessage,
} from "../src/llm-bridge.js";

/** Joins a RemoteLlm to a main-process client the way the two processes are joined. */
function connect(llm: LlmClient) {
  const sent: LlmRequestMessage[] = [];
  const remote: RemoteLlm = new RemoteLlm({
    postMessage(message) {
      sent.push(message);
      void serveLlmMessage(llm, structuredClone(message)).then((reply) =>
        remote.handleMessage(structuredClone(reply)),
      );
    },
  });
  return { remote, sent };
}

describe("model calls between the core and main processes", () => {
  it("carries the request and the reply, and keeps concurrent calls apart", async () => {
    const llm = new FakeLlm(["one", "two"]);
    const { remote, sent } = connect(llm);
    const replies = await Promise.all([
      remote.complete({ system: "s", messages: [{ role: "user", content: "a" }] }),
      remote.complete({ messages: [{ role: "user", content: "b" }] }),
    ]);
    expect(replies.map((r) => r.text)).toEqual(["one", "two"]);
    expect(llm.requests.map((r) => r.messages[0]!.content)).toEqual(["a", "b"]);
    expect(sent.map((m) => m.id)).toEqual([1, 2]);
    expect(remote.supportsImages).toBe(true);
  });

  it("passes on no provider error text", async () => {
    const secret = "sk-should-not-travel";
    const { remote } = connect({
      complete: async () => {
        throw new Error(`401 for key ${secret}`);
      },
    });
    const error = (await remote.complete({ messages: [] }).then(
      () => new Error("resolved"),
      (e: unknown) => e,
    )) as Error;
    expect(error.message).toBe(LLM_FAILED);
    expect(error.message).not.toContain(secret);
  });

  it("keeps an unsupported-input refusal recognisable", async () => {
    const { remote } = connect(new FakeLlm([], { supportsImages: false }));
    await expect(
      remote.complete({
        messages: [
          { role: "user", content: "x", images: [{ mediaType: "image/png", data: "AA==" }] },
        ],
      }),
    ).rejects.toBeInstanceOf(UnsupportedInputError);
  });

  it("ignores messages that are not model requests or replies", async () => {
    expect(await serveLlmMessage(new FakeLlm(), { type: "request", id: 1 })).toBeNull();
    const remote = new RemoteLlm({ postMessage: () => undefined });
    expect(() => remote.handleMessage({ type: "llm-reply", id: 9, ok: true })).not.toThrow();
  });
});
