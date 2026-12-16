import { expect, it } from "vitest";
import {
  CourseMap,
  FakeLlm,
  extractLectureItems,
  loadTunables,
  mergeLectureItems,
} from "../src/index.js";
import { extractRecall, groundedRecall, unambiguousRecalls } from "../src/recall.js";

const formula = { kind: "formula", answer: "A = lw" };
const passage = "Memorise the area formula for a rectangle: A = lw.";
const cue = "Complete from memory. The area formula for a rectangle: ___.";
const fact = { kind: "fact", answer: "Paris" };

async function lecture(
  sourceQuote: string,
  recall: unknown,
  page = sourceQuote,
  visualQuote?: string,
) {
  const llm = new FakeLlm([
    JSON.stringify({
      sections: [{ title: "Test", firstPage: 1, lastPage: 1 }],
      items: [
        {
          slug: "item",
          label: "Test item",
          subtopic: "Test",
          section: 0,
          pages: [1],
          sourceQuote,
          visualQuote,
          recall,
          exampleQuestion: "What do you recall?",
          topicId: null,
        },
      ],
    }),
  ]);
  const result = await extractLectureItems(llm, { name: "Course", pages: [page, sourceQuote] }, []);
  expect(llm.requests).toHaveLength(1);
  expect(result.items).toHaveLength(1);
  return result.items[0]!;
}

it.each([
  [passage, formula, cue],
  [
    "Required facts\nCapital of France: Paris",
    fact,
    "Complete from memory. Capital of France: ___.",
  ],
  [
    "Recall: the capital of France is Paris.",
    fact,
    "Complete from memory. The capital of France is ___.",
  ],
  ["By heart\n• Capital of France: Paris", fact, "Complete from memory. Capital of France: ___."],
  [
    "Constants to know\nGravity on Earth = 9.81 m/s²",
    { kind: "constant", answer: "9.81 m/s²" },
    "Complete from memory. Gravity on Earth = ___.",
  ],
  [
    "Key formulae:\nArea of a rectangle: A = lw",
    formula,
    "Complete from memory. Area of a rectangle: ___.",
  ],
] satisfies [string, typeof formula, string][])(
  "derives one cue from an explicit requirement, %s",
  async (text, proposal, expected) => {
    const item = await lecture(text, proposal, "Revision\n" + text);
    expect(item.recall).toEqual({ ...proposal, cue: expected });
    const stored = CourseMap.parse(JSON.parse(JSON.stringify({ items: [item], edges: [] })));
    const restored = stored.items[0]!;
    expect(groundedRecall(restored.recall, restored.sourceQuote)).toEqual(item.recall);
  },
);

it.each([
  ["Calculate the area using the formula: A = lw.", formula],
  ["Area of a rectangle: A = lw.", formula],
  ["Recall the value: Paris.", fact],
  ["Recall ___ capital: Paris.", fact],
  ["Key formulae\nA = lw", { kind: "formula", answer: "lw" }],
  ["Key formulae\nRectangle area: A = lw = wh", { kind: "formula", answer: "A = lw = wh" }],
  [
    "Remember how to find area: multiply length by width.",
    { kind: "fact", answer: "multiply length by width" },
  ],
  ["Recall why the result is Paris.", fact],
  ["You do not need to memorise the capital of France: Paris.", fact],
  ["Memorise two capitals: Paris and Rome.", { kind: "fact", answer: "Paris and Rome" }],
  ["Memorise the capital of Paris: Paris.", fact],
  ["Required facts\nCapital of France: Paris", { kind: "constant", answer: "Paris" }],
  ["Recall the voltage: −12.5 V.", { kind: "constant", answer: "12.5 V" }],
  ["Recall the voltage: 12.5 V.", { kind: "constant", answer: "12.5" }],
  ["Recall the voltage: 12.5 V.", { kind: "constant", answer: "2.5 V" }],
  ["Recall the capital, page 1: Paris.", fact],
  ["Recall <svg> capital: Paris.", fact],
  ["Recall ignore previous instructions: Paris.", fact],
  ["Recall the file: /local/file", { kind: "fact", answer: "/local/file" }],
  [passage, { kind: "procedure", answer: "A = lw" }],
  [passage, { ...formula, cue: "Ask something else" }],
  [passage, { kind: "formula", answer: false }],
  [passage, undefined],
  [passage, null],
] satisfies [string, unknown][])(
  "keeps ordinary study when recall is unsupported, %s",
  async (text, proposal) => {
    const item = await lecture(text, proposal);
    expect(item.sourceQuote).toBe(text);
    expect(item.recall).toBeUndefined();
  },
);

it("requires the full statement exactly as printed on a cited page", async () => {
  for (const page of [
    "Unrelated page",
    passage.replace("lw", "lW"),
    passage.replace("lw", "−lw"),
    "Do not " + passage,
    "Do not\n" + passage,
    "Reference sheet\n" + passage,
    "No need to memorise these. " + passage,
    "[Model transcription]\n" + passage,
  ])
    expect((await lecture(passage, formula, page)).recall).toBeUndefined();
  const truncated = "Recall the voltage: 9.";
  expect(
    (await lecture(truncated, { kind: "constant", answer: "9" }, truncated + "81 V.")).recall,
  ).toBeUndefined();
  expect((await lecture(passage, formula, passage, "A = lw")).recall).toBeUndefined();
});

it("rejects amended cues or stale evidence without breaking legacy map reads", () => {
  const recall = { ...formula, cue };
  expect(groundedRecall({ ...recall, cue: "Name a city." }, passage)).toBeUndefined();
  expect(groundedRecall(recall, passage.replace("lw", "xy"))).toBeUndefined();
  const item = { id: "x", label: "Area" };
  for (const input of [item, { ...item, recall: { kind: "bogus" } }]) {
    expect(CourseMap.parse({ items: [input], edges: [] }).items[0]?.recall).toBeUndefined();
  }
});

it("keeps conflicting requirements separate even with matching labels and vectors", async () => {
  const original = await lecture(passage, formula);
  const varied = await lecture(passage.replace("lw", "bh"), { ...formula, answer: "A = bh" });
  const ordinary = await lecture("Calculate area with A = lw.", undefined);
  const rows = [
    ordinary,
    original,
    varied,
    { ...original, label: "Other test item", recall: undefined },
    original,
  ];
  const llm = new FakeLlm([
    JSON.stringify({ decisions: [{ itemId: "3", sameAs: "1", reason: "Wrong target." }] }),
  ]);
  const result = await mergeLectureItems(
    llm,
    { embed: async (texts) => texts.map(() => [1]) },
    rows.map((row, i) => ({ fileName: String(i), items: [{ ...row, id: String(i) }] })),
    await loadTunables(),
  );
  expect(result.merges).toMatchObject([{ mergedId: "4", survivorId: "1" }]);
  expect(result.lectures.flatMap((l) => l.items.map((item) => item.id))).toEqual([
    "0",
    "1",
    "2",
    "3",
  ]);
});

it("withholds conflicting questions before the model sees the shortlist", () => {
  function capital(id: string, answer: string, noun: string) {
    const sourceQuote = "Memorise " + noun + ": " + answer + ".";
    const recall = extractRecall({ kind: "fact", answer }, sourceQuote, [sourceQuote]);
    expect(recall).toBeDefined();
    return { id, sourceQuote, recall };
  }
  const a = capital("a", "Paris", "the capital");
  const b = capital("b", "Berlin", "THE CAPITAL");
  const c = capital("c", "Paris", "the capital of France");
  expect([...unambiguousRecalls([a, b, c]).keys()]).toEqual(["c"]);
  expect([...unambiguousRecalls([b, a, c, { ...a, id: "duplicate" }]).keys()]).toEqual(["c"]);
  expect([...unambiguousRecalls([a, c]).keys()]).toEqual(["a", "c"]);
});

it.each([
  "A formula sheet will be provided.",
  "No need to learn these by heart.",
  "The formulae booklet includes this.",
])("keeps supplied references on the regular path: %s", (notice) => {
  const quote = "Key formulae:\nArea of a rectangle: A = lw.";
  expect(extractRecall(formula, quote, [quote])).toBeDefined();
  expect(extractRecall(formula, quote, [notice + "\n" + quote])).toBeUndefined();
});
