import { describe, expect, it } from "vitest";
import { emptyMap, extractMap, FakeLlm } from "../src/index.js";

describe("LLM interface", () => {
  it("FakeLlm replays scripted replies and records requests", async () => {
    const llm = new FakeLlm(["first", "second"]);
    expect((await llm.complete({ messages: [{ role: "user", content: "hi" }] })).text).toBe(
      "first",
    );
    expect((await llm.complete({ messages: [] })).text).toBe("second");
    expect(llm.requests).toHaveLength(2);
    await expect(llm.complete({ messages: [] })).rejects.toThrow(/no replies left/);
  });
});

describe("extraction", () => {
  it("rejects an empty upload before calling the model", async () => {
    const llm = new FakeLlm();
    await expect(extractMap(llm, [], emptyMap())).rejects.toThrow(/readable text/);
    expect(llm.requests).toEqual([]);
  });
});
