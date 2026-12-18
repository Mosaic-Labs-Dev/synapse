import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  generateShortAnswer,
  LlmOutputError,
  markingResultSchema,
  QuestionSpec,
  type Item,
} from "../src/index.js";

const perimeter = {
  id: "perimeter",
  label: "Perimeter of a square",
  subtopic: "Polygons",
  sourceQuote: "A square has four equal sides.",
  exampleQuestion: "What is the perimeter of a square of side 1 m?",
};
const units = { id: "units", label: "Metres to centimetres" };
const lengthPart = { itemId: perimeter.id, marks: 2, criteria: "Multiply the side by four." };
const unitPart = { itemId: units.id, marks: 1, criteria: "Convert metres to centimetres." };
const single = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "How much ribbon will go around a square of side 2 m?",
  itemIds: [perimeter.id],
  rubric: [lengthPart],
} satisfies QuestionSpec;
const both = {
  ...single,
  prompt: single.prompt + " Show your working and give the length in centimetres.",
  itemIds: [perimeter.id, units.id],
  rubric: [unitPart, lengthPart],
};

describe("generateShortAnswer", () => {
  it("sends the chosen item without file or learner metadata and returns a free-text spec", async () => {
    const item = {
      ...perimeter,
      source: { fileName: "geometry.txt", pages: [1] },
      learnerId: "unrelated",
    };
    const llm = new FakeLlm([JSON.stringify(single)]);
    const result = await generateShortAnswer(llm, [item]);
    expect(result).toStrictEqual(single);
    expect(llm.requests).toHaveLength(1);
    const { messages } = llm.requests[0]!;
    expect(messages).toHaveLength(1);
    expect(messages[0]!.role).toBe("user");
    expect(JSON.parse(messages[0]!.content)).toStrictEqual([perimeter]);
  });

  it("binds by ID even if the model reorders the items or rubric", async () => {
    const llm = new FakeLlm([JSON.stringify(both)]);
    const result = await generateShortAnswer(llm, [units, perimeter]);
    expect(JSON.parse(llm.requests[0]!.messages[0]!.content)).toStrictEqual([units, perimeter]);
    expect(result).toStrictEqual(both);
    expect(QuestionSpec.parse(result)).toStrictEqual(both);
    expect(() => markingResultSchema(result)).not.toThrow();
  });

  it("asks for a correction when a valid spec silently changes the selection", async () => {
    const other = {
      ...both,
      itemIds: [perimeter.id, "area"],
      rubric: [lengthPart, { ...unitPart, itemId: "area" }],
    };
    expect(QuestionSpec.parse(other)).toStrictEqual(other);
    const llm = new FakeLlm([JSON.stringify(other), JSON.stringify(both)]);
    await expect(generateShortAnswer(llm, [perimeter, units])).resolves.toStrictEqual(both);
    expect(llm.requests[1]!.messages.at(-1)?.content).toContain("chosen item IDs");
  });

  it.each([
    ["omitted item", single],
    ["missing part", { ...both, rubric: [lengthPart] }],
    ["duplicate part", { ...both, rubric: [unitPart, unitPart] }],
    ["unselected part", { ...both, rubric: [unitPart, { ...lengthPart, itemId: "area" }] }],
    ["no criteria", { ...both, rubric: [unitPart, { ...lengthPart, criteria: " " }] }],
    ["no marks", { ...both, rubric: [unitPart, { ...lengthPart, marks: 0 }] }],
    ["blank prompt", { ...both, prompt: " " }],
    ["wrong version", { ...both, version: 2 }],
    ["extra key", { ...both, answer: "800 cm" }],
    ["expression", { ...both, answerType: "expression", expectedLatex: "800" }],
    [
      "multiple-choice question",
      {
        ...both,
        format: "multiple-choice",
        answerType: "single-choice",
        options: ["8 cm", "800 cm"],
        correctOption: 1,
      },
    ],
  ])("rejects a persistent error (%s)", async (_, reply) => {
    const text = JSON.stringify(reply);
    const llm = new FakeLlm([text, text]);
    await expect(generateShortAnswer(llm, [perimeter, units])).rejects.toThrow(LlmOutputError);
  });

  it.each<{ items: Item[] }>([
    { items: [] },
    { items: [perimeter, { ...units, id: perimeter.id }] },
    { items: [{ ...units, id: " " }] },
    { items: [{ ...units, label: "\t" }] },
  ])("rejects invalid inputs before requesting a question ($items)", async ({ items }) => {
    const llm = new FakeLlm();
    await expect(generateShortAnswer(llm, items)).rejects.toThrow();
    expect(llm.requests).toHaveLength(0);
  });
});
