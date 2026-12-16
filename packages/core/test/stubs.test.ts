import { describe, expect, it } from "vitest";
import {
  emptyMap,
  emptyStudentData,
  extractMap,
  FakeLlm,
  loadTunables,
  NotImplementedError,
  selectNext,
} from "../src/index.js";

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

describe("algorithm stubs", () => {
  it("rejects an empty upload before calling the model", async () => {
    const llm = new FakeLlm();
    await expect(extractMap(llm, [], emptyMap())).rejects.toThrow(/readable text/);
    expect(llm.requests).toEqual([]);
  });

  it("the selector signals that it is not implemented", async () => {
    const tunables = await loadTunables();
    expect(() => selectNext(emptyStudentData("s"), tunables, new Date())).toThrow(
      NotImplementedError,
    );
  });
});
