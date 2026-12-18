import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  figuresForItems,
  generateShortAnswerWithFigures,
  LlmOutputError,
  prepareShortAnswerWithFigures,
  type LlmImage,
  type QuestionSpec,
} from "../src/index.js";

// Placeholder image bytes, not real course pages.
const image = (page: number): LlmImage => ({ mediaType: "image/png", data: `cGFnZS${page}` });
const pageImage = (fileName: string, page: number) =>
  fileName === "circuits.pdf" && page !== 9 ? image(page) : undefined;

const divider = {
  id: "divider",
  label: "Voltage divider",
  source: { fileName: "circuits.pdf", pages: [3, 4] },
};
const ohm = { id: "ohm", label: "Ohm's law", source: { fileName: "circuits.pdf", pages: [3, 9] } };
const uncited = { id: "units", label: "Units" };
const question = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "In the circuit in the figure, find the output voltage.",
  itemIds: ["divider"],
  rubric: [{ itemId: "divider", marks: 2, criteria: "Vout = Vin R2/(R1+R2)." }],
} satisfies QuestionSpec;

describe("figuresForItems (#159)", () => {
  it("takes each cited page once, with its file and page, where the app rendered it", () => {
    const figures = figuresForItems([divider, ohm, uncited], pageImage);
    expect(figures.map(({ id, fileName, page }) => ({ id, fileName, page }))).toEqual([
      { id: "circuits.pdf#3", fileName: "circuits.pdf", page: 3 },
      { id: "circuits.pdf#4", fileName: "circuits.pdf", page: 4 },
    ]);
    expect(figures[0]!.image).toEqual(image(3));
  });
});

describe("generateShortAnswerWithFigures", () => {
  const figures = figuresForItems([divider], pageImage);

  it("sends the figures as images and returns the one the question uses", async () => {
    const llm = new FakeLlm([JSON.stringify({ question, figureId: "circuits.pdf#4" })], {
      supportsImages: true,
    });
    const result = await generateShortAnswerWithFigures(llm, [divider], figures);
    expect(result.question).toEqual(question);
    expect(result.figure).toMatchObject({ fileName: "circuits.pdf", page: 4 });
    const message = llm.requests[0]!.messages[0]!;
    expect(message.images).toEqual([image(3), image(4)]);
    expect(JSON.parse(message.content).figures).toEqual([
      { id: "circuits.pdf#3", fileName: "circuits.pdf", page: 3 },
      { id: "circuits.pdf#4", fileName: "circuits.pdf", page: 4 },
    ]);
    expect(prepareShortAnswerWithFigures([divider], figures).prompts).toEqual([
      { name: "short-answer", version: 1 },
      { name: "figures", version: 1 },
    ]);
  });

  it("lets the model use no figure, and rejects a figure it wasn't given", async () => {
    const none = new FakeLlm([JSON.stringify({ question, figureId: null })], {
      supportsImages: true,
    });
    await expect(generateShortAnswerWithFigures(none, [divider], figures)).resolves.toEqual({
      question,
      figure: null,
    });
    const invented = JSON.stringify({ question, figureId: "other.pdf#1" });
    const bad = new FakeLlm([invented, invented], { supportsImages: true });
    await expect(generateShortAnswerWithFigures(bad, [divider], figures)).rejects.toThrow(
      LlmOutputError,
    );
  });

  it("falls back to the plain question for a text-only model or with no figures", async () => {
    const textOnly = new FakeLlm([JSON.stringify(question)]);
    await expect(generateShortAnswerWithFigures(textOnly, [divider], figures)).resolves.toEqual({
      question,
      figure: null,
    });
    expect(textOnly.requests[0]!.messages[0]!.images).toBeUndefined();
    const plain = new FakeLlm([JSON.stringify(question)], { supportsImages: true });
    await generateShortAnswerWithFigures(plain, [divider], []);
    expect(plain.requests[0]!.messages[0]!.images).toBeUndefined();
  });
});
