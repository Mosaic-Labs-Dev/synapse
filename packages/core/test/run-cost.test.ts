import { describe, expect, it } from "vitest";
import {
  formatRunSummary,
  loadModelPrices,
  parseModelPrices,
  RunUsage,
  summarizeRun,
  type ModelPrice,
} from "../src/extraction/run-cost.js";
import { FakeLlm } from "../src/llm/fake-llm.js";

// Fixture prices for the arithmetic only; they are not real list prices.
const price: ModelPrice = {
  provider: "test",
  model: "priced-model",
  inputPerMillion: 2,
  outputPerMillion: 10,
  source: "https://example.com/pricing",
  checkedOn: "2026-01-01",
};
const ask = { messages: [{ role: "user" as const, content: "hi" }] };

async function run(replies: ConstructorParameters<typeof FakeLlm>[0]) {
  const usage = new RunUsage();
  const llm = new FakeLlm(replies);
  const syllabus = usage.forStep("syllabus", llm);
  const items = usage.forStep("items", llm);
  await syllabus.complete(ask);
  await items.complete(ask);
  await items.complete(ask);
  return usage;
}

describe("RunUsage", () => {
  it("records tokens and model per step and passes replies through", async () => {
    const usage = new RunUsage();
    const reply = { text: "ok", model: "priced-model", usage: { inputTokens: 3, outputTokens: 4 } };
    const llm = usage.forStep("links", new FakeLlm([reply]));
    expect(await llm.complete(ask)).toEqual(reply);
    expect(usage.entries).toEqual([
      { step: "links", model: "priced-model", usage: { inputTokens: 3, outputTokens: 4 } },
    ]);
  });
});

describe("summarizeRun", () => {
  it("totals tokens per step and estimates cost from the price file", async () => {
    const usage = await run([
      { text: "a", model: "priced-model", usage: { inputTokens: 1000, outputTokens: 200 } },
      { text: "b", model: "priced-model", usage: { inputTokens: 500, outputTokens: 100 } },
      { text: "c", model: "priced-model", usage: { inputTokens: 500, outputTokens: 0 } },
    ]);
    const summary = summarizeRun(usage.entries, [price]);
    expect(summary.steps).toEqual([
      { step: "syllabus", calls: 1, unreported: 0, inputTokens: 1000, outputTokens: 200 },
      { step: "items", calls: 2, unreported: 0, inputTokens: 1000, outputTokens: 100 },
    ]);
    expect(summary.total).toEqual({
      calls: 3,
      unreported: 0,
      inputTokens: 2000,
      outputTokens: 300,
    });
    // 2000 × 2 / 1e6 + 300 × 10 / 1e6
    expect(summary.knownCost).toBeCloseTo(0.007, 12);
    expect(summary.incomplete).toBe(false);
    const text = formatRunSummary(summary);
    expect(text).toContain(
      "estimate $0.0070 (price checked 2026-01-01, https://example.com/pricing)",
    );
    expect(text).toContain("step items: 2 call(s), 1000 input and 100 output tokens");
  });

  it("reports cost unknown for an unpriced model instead of guessing", async () => {
    const usage = await run([
      { text: "a", model: "other-model", usage: { inputTokens: 10, outputTokens: 5 } },
      { text: "b", model: "priced-model", usage: { inputTokens: 1e6, outputTokens: 0 } },
      "no usage reported",
    ]);
    const summary = summarizeRun(usage.entries, [price]);
    expect(summary.models.find((m) => m.model === "other-model")?.cost).toBeNull();
    expect(summary.knownCost).toBe(2);
    expect(summary.total.unreported).toBe(1);
    expect(summary.incomplete).toBe(true);
    const text = formatRunSummary(summary);
    expect(text).toContain("cost unknown (no price for other-model)");
    expect(text).toContain("cost unknown (no price for unknown model)");
    expect(text).toContain("1 call(s) reported no usage");
    expect(text).toContain("estimated cost $2.0000 (partial)");
  });

  it("has no cost at all when no model is priced", async () => {
    const usage = await run(["a", "b", "c"]);
    const summary = summarizeRun(usage.entries, []);
    expect(summary.knownCost).toBeNull();
    expect(formatRunSummary(summary)).toContain("estimated cost unknown");
  });
});

describe("model prices", () => {
  it("ships with no prices until one is checked (C106 is TBD)", async () => {
    expect(await loadModelPrices()).toEqual([]);
  });

  it("requires a source URL and check date for each price", () => {
    const yaml = (extra: string) =>
      `prices:\n  - provider: test\n    model: m\n    inputPerMillion: 1\n    outputPerMillion: 2\n${extra}`;
    expect(
      parseModelPrices(yaml("    source: https://example.com\n    checkedOn: 2026-01-01\n")),
    ).toHaveLength(1);
    expect(() => parseModelPrices(yaml("    checkedOn: 2026-01-01\n"))).toThrow();
    expect(() => parseModelPrices(yaml("    source: https://example.com\n"))).toThrow();
  });

  it("rejects two prices for one model", () => {
    const entry =
      "  - provider: test\n    model: m\n    inputPerMillion: 1\n    outputPerMillion: 2\n    source: https://example.com\n    checkedOn: 2026-01-01\n";
    expect(() => parseModelPrices(`prices:\n${entry}${entry}`)).toThrow(/more than one price/);
  });
});
