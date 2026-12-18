import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  generateFeedback,
  LlmOutputError,
  markInCode,
  type NumericalRule,
  type QuestionSpec,
} from "../src/index.js";

// Explanations on top of the code markers in packages/core/src/marking (ADR-0097).

const choice: QuestionSpec = {
  version: 1,
  format: "multiple-choice",
  answerType: "single-choice",
  prompt: "Which unit measures resistance?",
  options: ["ampere", "ohm", "volt"],
  correctOption: 1,
  misconceptions: ["Confuses current with resistance.", null, null],
  itemIds: ["units"],
  rubric: [{ itemId: "units", marks: 1, criteria: "Choose ohms." }],
};

const rule = {
  source: "test",
  value: { min: "2.9", max: "3.1", includeMin: true, includeMax: true },
  precision: null,
  unit: { kind: "none" },
} satisfies NumericalRule;
const numerical: QuestionSpec = {
  version: 1,
  format: "free-text",
  answerType: "numerical",
  prompt: "Find R for 6 V and 2 A.",
  itemIds: ["a", "b"],
  rubric: [
    { itemId: "a", marks: 1, criteria: "Value of R", numerical: rule },
    { itemId: "b", marks: 1, criteria: "Value of R again", numerical: rule },
  ],
};

function marked(spec: QuestionSpec, answer: Parameters<typeof markInCode>[1]) {
  const outcome = markInCode(spec, answer);
  if (outcome.status !== "marked") throw new Error(outcome.reason);
  return outcome.result;
}

describe("generateFeedback after the code markers", () => {
  it("explains a wrong choice, passing the distractor's misconception and the key", async () => {
    const result = marked(choice, { response: "ampere", selectedOption: 0 });
    const llm = new FakeLlm([
      JSON.stringify({ parts: [{ itemId: "units", feedback: "Amperes measure current." }] }),
    ]);
    const out = await generateFeedback(llm, choice, 0, result);
    const sent = JSON.parse(llm.requests[0]!.messages[0]!.content);
    expect(sent.correctOptionText).toBe("ohm");
    expect(sent.parts[0].misconception).toBe("Confuses current with resistance.");
    expect(out.parts[0]).toStrictEqual({
      ...result.parts[0],
      feedback: "Amperes measure current.",
    });
  });

  it("makes no call for a correct choice", async () => {
    const result = marked(choice, { response: "ohm", selectedOption: 1 });
    const llm = new FakeLlm();
    expect(await generateFeedback(llm, choice, 1, result)).toStrictEqual(result);
    expect(llm.requests).toHaveLength(0);
  });

  it("explains every part when all numerical parts are missed, keeping scores", async () => {
    const result = marked(numerical, { response: "5" });
    expect(result.parts.map((p) => p.score)).toStrictEqual([0, 0]);
    const reply = { parts: ["a", "b"].map((itemId) => ({ itemId, feedback: `Why ${itemId}.` })) };
    const llm = new FakeLlm(["```json\n" + JSON.stringify(reply) + "\n```"]);
    const out = await generateFeedback(llm, numerical, "5", result);
    expect(out.parts.map((p) => p.feedback)).toStrictEqual(["Why a.", "Why b."]);
    expect(out.parts.map((p) => [p.itemId, p.score, p.markingConfidence])).toStrictEqual(
      result.parts.map((p) => [p.itemId, p.score, p.markingConfidence]),
    );
  });

  it("makes no call for a perfect numerical answer", async () => {
    const result = marked(numerical, { response: "3" });
    const llm = new FakeLlm();
    expect(await generateFeedback(llm, numerical, "3", result)).toStrictEqual(result);
    expect(llm.requests).toHaveLength(0);
  });

  it("surfaces a model or network failure and leaves the result as marked", async () => {
    const result = marked(numerical, { response: "5" });
    const original = structuredClone(result);
    // FakeLlm with no replies throws, as an unreachable or unkeyed model would.
    await expect(generateFeedback(new FakeLlm(), numerical, "5", result)).rejects.toThrow();
    const bad = JSON.stringify({ parts: [{ itemId: "a", feedback: "x" }] });
    await expect(generateFeedback(new FakeLlm([bad, bad]), numerical, "5", result)).rejects.toThrow(
      LlmOutputError,
    );
    expect(result).toStrictEqual(original);
  });
});
