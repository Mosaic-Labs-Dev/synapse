import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  fadeWorkedExample,
  generateWorkedExample,
  LlmOutputError,
  prepareWorkedExample,
  visibleFadedExample,
  type WorkedExample,
} from "../src/index.js";

const item = {
  id: "ohm",
  label: "Ohm's law",
  sourceQuote: "V = IR",
  source: { fileName: "circuits.pdf", pages: [2] },
};
const example = {
  version: 1,
  format: "worked-example",
  itemId: "ohm",
  problem: "A 4 ohm resistor carries 2 A. Find the voltage across it.",
  steps: [
    { explanation: "Write Ohm's law.", result: "V = IR" },
    { explanation: "Substitute the values.", result: "V = 2 × 4" },
    { explanation: "Multiply.", result: "V = 8 V" },
  ],
} satisfies WorkedExample;

describe("generateWorkedExample (#99)", () => {
  it("sends the item without file metadata and returns the steps", async () => {
    const llm = new FakeLlm([JSON.stringify(example)]);
    await expect(generateWorkedExample(llm, item)).resolves.toStrictEqual(example);
    expect(JSON.parse(llm.requests[0]!.messages[0]!.content)).toStrictEqual({
      id: "ohm",
      label: "Ohm's law",
      sourceQuote: "V = IR",
    });
    expect(prepareWorkedExample(item).prompts).toEqual([{ name: "worked-example", version: 1 }]);
  });

  it("rejects a reply for another item or with fewer than two steps", async () => {
    const other = { ...example, itemId: "power" };
    const short = { ...example, steps: [example.steps[2]] };
    for (const bad of [other, short]) {
      const llm = new FakeLlm([JSON.stringify(bad), JSON.stringify(bad)]);
      await expect(generateWorkedExample(llm, item)).rejects.toThrow(LlmOutputError);
    }
  });
});

describe("fadeWorkedExample", () => {
  it("hides exactly the masked steps and keeps their keys private", () => {
    const faded = fadeWorkedExample(example, [false, true, true]);
    expect(faded.format).toBe("faded-worked-example");
    expect(faded.steps.map((s) => s.hidden)).toEqual([false, true, true]);
    expect(faded.steps[2]).toEqual({ hidden: true, key: example.steps[2] });
    const visible = visibleFadedExample(faded);
    expect(visible.steps).toEqual([
      { hidden: false, explanation: "Write Ohm's law.", result: "V = IR" },
      { hidden: true },
      { hidden: true },
    ]);
    expect(JSON.stringify(visible)).not.toContain("8 V");
  });

  it("fades from either end, as the mask says; the order is the fading rule's choice", () => {
    expect(fadeWorkedExample(example, [true, false, false]).steps.map((s) => s.hidden)).toEqual([
      true,
      false,
      false,
    ]);
    expect(fadeWorkedExample(example, [false, false, false]).steps.every((s) => !s.hidden)).toBe(
      true,
    );
  });

  it("needs one flag per step", () => {
    expect(() => fadeWorkedExample(example, [true])).toThrow(/one hide flag per step/);
  });
});
