import { expect, it } from "vitest";
import { markFreeText, type LlmClient } from "@synapse/core";

const script = new URL("./geometry-practice.mjs", import.meta.url);
const llm: LlmClient = (await import(script.href)).geometryProvider();

type Previous = { kind: string; target: number };
async function guide(instruction: string, previous?: Previous, memory = "untagged") {
  // Reverse the initial course order. Keys follow the current candidate list.
  const targets = [
    { key: 0, label: "Volume of a cuboid", passage: "Volume", visits: 0, memory: "untagged" },
    { key: 1, label: "Area of a rectangle", passage: "Area", visits: 0, memory },
  ];
  const content = JSON.stringify({ targets, instruction, previous, turn: 0 });
  const reply = await llm.complete({
    system: "Guide the next activity for the learner.",
    messages: [{ role: "user", content }],
  });
  return JSON.parse(reply.text) as Previous & { prompt: string; marks?: number; criteria?: string };
}

async function marker(instruction: string) {
  const { prompt, marks, criteria } = await guide(instruction);
  if (!marks || !criteria) throw new Error("Missing practice question");
  return async (answer: string) => {
    const result = await markFreeText(
      llm,
      {
        version: 1,
        format: "free-text",
        answerType: "text",
        prompt,
        itemIds: ["target"],
        rubric: [{ itemId: "target", marks, criteria }],
      },
      answer,
    );
    return result.parts[0]!;
  };
}

it("accepts square centimetres in spoken and written forms, never lengths or volumes", async () => {
  const mark = await marker("");
  for (const answer of [
    "12",
    "12.0 cm²",
    "12cm^2",
    "12 centimeters squared",
    "12 centimetres squared",
    "12 square cm",
    "twelve square centimetres",
  ]) {
    expect((await mark(answer)).score, answer).toBe(1);
  }
  for (const answer of ["12 cm", "12 cm³", "12 m²", "12 cubic centimetres", "12 or 13", "14"]) {
    expect(await mark(answer), answer).toMatchObject({
      score: 0,
      feedback: "The area of a rectangle is its length times its width.",
    });
  }
});

it("checks calculations, described grids and formulas against the named question", async () => {
  const volume = await marker("volume");
  for (const answer of [
    "30",
    "30 cubic centimeters",
    "6 cm² × 5 cm = 30 cm³",
    "multiply six by five",
    "six times five is thirty",
  ]) {
    expect((await volume(answer)).score, answer).toBe(1);
  }
  for (const answer of ["30 cm²", "6 × 5 = 11", "5,6", "5 cm² × 6 cm"]) {
    expect((await volume(answer)).score, answer).toBe(0);
  }
  const drawing = await marker("drawing");
  expect((await drawing("Three rows of four squares.")).score).toBe(1);
  expect((await drawing("2 × 6")).score).toBe(1);
  expect((await drawing("2 rows and 4 columns")).score).toBe(0);
  const memory = await marker("formula");
  expect((await memory("A = lw")).score).toBe(1);
  expect((await memory("length times width")).score).toBe(1);
  expect((await memory("length + width")).score).toBe(0);
});

it("follows session requests and never repeats a waiting card", async () => {
  const first = await guide("");
  expect(first).toMatchObject({ kind: "worded", target: 1 });
  expect(first.prompt).not.toContain("Enter a number");
  expect(await guide("repeat this", first)).toEqual(first);
  expect(await guide("move on", first)).toMatchObject({ kind: "open", target: 0 });
  expect(await guide("teach me volume", first)).toMatchObject({ kind: "text", target: 0 });
  expect(await guide("explain area", first)).toMatchObject({ kind: "image", target: 1 });
  const video = await guide("show an animation", first);
  expect(video.kind).toBe("video");
  expect(await guide("", video)).toMatchObject({ kind: "choice", target: 0 });
  const worked = await guide("worked example", first);
  expect(worked.kind).toBe("worked");
  const card = await guide("", worked);
  expect(card).toMatchObject({ kind: "memory", target: 1, tag: "memorisation" });
  expect(await guide("repeat", card, "waiting")).toMatchObject({ kind: "worded", target: 1 });
  expect(await guide("repeat", card, "due")).toEqual(card);
});
