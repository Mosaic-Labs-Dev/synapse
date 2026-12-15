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
  it("say they are not implemented and link their issue", async () => {
    await expect(extractMap(new FakeLlm(), [], emptyMap())).rejects.toThrow(/issues\/4/);
    const tunables = await loadTunables();
    expect(() => selectNext(emptyStudentData("s"), tunables, new Date())).toThrow(
      NotImplementedError,
    );
  });
});
