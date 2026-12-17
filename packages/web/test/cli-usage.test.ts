import { afterEach, expect, it, vi } from "vitest";
import { FakeLlm } from "@vanilla/core";
import { trackUsage } from "../src/cli/usage.js";

// Remove only the exit handlers these tests add.
const existing = new Set(process.listeners("exit"));
afterEach(() => {
  for (const listener of process.listeners("exit")) {
    if (!existing.has(listener)) process.off("exit", listener);
  }
});

it("prints the run summary on exit after recording each call", async () => {
  const print = vi.fn();
  const before = process.listenerCount("exit");
  const llm = await trackUsage(
    new FakeLlm([{ text: "a", model: "m", usage: { inputTokens: 4, outputTokens: 1 } }]),
    "syllabus",
    print,
  );
  await llm.complete({ messages: [] });
  expect(process.listenerCount("exit")).toBe(before + 1);
  process.emit("exit", 0);
  expect(print).toHaveBeenCalledOnce();
  const text = print.mock.calls[0]![0] as string;
  expect(text).toContain("step syllabus: 1 call(s), 4 input and 1 output tokens");
  expect(text).toContain("cost unknown (no price for m)");
});

it("prints nothing when no call was made", async () => {
  const print = vi.fn();
  await trackUsage(new FakeLlm([]), "links", print);
  process.emit("exit", 0);
  expect(print).not.toHaveBeenCalled();
});
