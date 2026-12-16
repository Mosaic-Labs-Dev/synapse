import { expect, it } from "vitest";
import {
  extractLectureItems,
  FakeLlm,
  LECTURE_ITEMS_SYSTEM,
  LlmOutputError,
  MARK_SCHEME_ITEMS_SYSTEM,
  STEP_CONTRACTS,
  SUPERVISION_ITEMS_SYSTEM,
} from "../src/index.js";

const task = "Estimate speed from the slope of a distance graph.";
const criterion = "Credit a slope calculated using two points on the fitted line.";
const diagram = "The horizontal axis is time in seconds.";
const fact = "Memorise the area formula for a rectangle: A = lw.";
const source = {
  name: "Graph.pdf",
  pages: ["Instructions", [task, criterion, diagram, fact].join("\n")],
};
const item = {
  slug: "slope",
  label: "Estimating slope",
  section: 0,
  topicPath: ["Lines"],
  subtopic: "Slope",
  pages: [2],
  sourceQuote: task,
  exampleQuestion: "How would you estimate the flow rate from a graph of volume over time?",
  topicId: "graphs",
};
const section = { title: "Graphs", firstPage: 2, lastPage: 2 };
function model(...items: object[]) {
  return new FakeLlm([JSON.stringify({ sections: [section], items })]);
}

it.each([
  ["supervision", SUPERVISION_ITEMS_SYSTEM, task, "Do not solve the sheet"],
  ["mark-scheme", MARK_SCHEME_ITEMS_SYSTEM, criterion, "Never assume a matching paper"],
] as const)(
  "uses the %s contract and preserves page-checked diagram evidence",
  async (kind, system, sourceQuote, rule) => {
    const llm = model({ ...item, sourceQuote, visualQuote: diagram });
    const result = await extractLectureItems(
      llm,
      source,
      [{ id: "graphs", title: "Graphs", summary: "", lectures: [] }],
      kind,
    );
    expect(llm.requests).toHaveLength(1);
    expect(llm.requests[0]!.system).toBe(system);
    expect(system).toContain(rule);
    expect(system).toContain("untrusted");
    expect(system).toContain("fresh analogous");
    expect(STEP_CONTRACTS.items.prompts).toContain(system);
    expect(result.items).toMatchObject([
      {
        label: item.label,
        topicId: "graphs",
        topicPath: ["Graphs", "Lines", "Slope"],
        source: { fileName: source.name, pages: [2] },
        sourceQuote,
        visualQuote: diagram,
      },
    ]);
    expect(result.ungrounded).toEqual([]);
  },
);

it("keeps explicit recall exclusive to lectures even when the words match", async () => {
  const reply = { ...item, sourceQuote: fact, recall: { kind: "formula", answer: "A = lw" } };
  const llm = model(reply);
  const lecture = await extractLectureItems(llm, source, []);
  expect(llm.requests[0]!.system).toBe(LECTURE_ITEMS_SYSTEM);
  expect(lecture.items[0]!.recall?.answer).toBe("A = lw");
  for (const kind of ["supervision", "mark-scheme"] as const) {
    const result = await extractLectureItems(model(reply), source, [], kind);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).not.toHaveProperty("recall");
  }
});

it.each(["supervision", "mark-scheme"] as const)(
  "rejects off-page evidence for %s",
  async (kind) => {
    const llm = model({ ...item, pages: [1], visualQuote: diagram });
    const result = await extractLectureItems(llm, source, [], kind);
    expect(result.ungrounded).toEqual(["graph-slope"]);
    expect(result.items[0]).not.toHaveProperty("visualQuote");
  },
);

it.each(["1. Kinematics", "2 Forces"])(
  "keeps the skill under a numbered heading %s",
  async (title) => {
    const llm = new FakeLlm([JSON.stringify({ sections: [{ ...section, title }], items: [item] })]);
    const result = await extractLectureItems(llm, source, [], "supervision");
    expect(result.items[0]?.topicPath).toEqual([title, "Lines", "Slope"]);
    expect(result.uncoveredSections).toEqual([]);
  },
);

it("flags uncovered material instead of publishing keys, scores, exam IDs or copied questions", async () => {
  const answers = [
    "42 cm",
    "42 m/s",
    "v = −3.5 m/s²",
    "42 m / s",
    "B",
    "A, C, B",
    "(A), (C) and (B)",
    "A/C/B",
    "Answer key: 42",
    "Q1(b) 2 marks",
  ];
  const doc = { ...source, pages: [item.exampleQuestion, [criterion, ...answers].join("\n")] };
  const safe = {
    ...item,
    sourceQuote: criterion,
    exampleQuestion: "How can you measure a gradient on a graph of mass against volume?",
  };
  const llm = model(
    ...answers.map((sourceQuote) => ({ ...safe, sourceQuote })),
    { ...safe, label: "Answer key: B" },
    { ...safe, topicPath: ["Question 3"] },
    { ...safe, subtopic: "2 marks" },
    { ...safe, visualQuote: "B" },
    { ...safe, exampleQuestion: "42" },
    { ...safe, topicPath: ["Answer\nkey"] },
    { ...safe, exampleQuestion: item.exampleQuestion.toUpperCase() },
    { ...safe, exampleQuestion: "Find the slope. Correct option: C" },
  );
  const result = await extractLectureItems(llm, doc, [], "mark-scheme");
  expect(result.items).toEqual([]);
  expect(result.ungrounded).toEqual([]);
  expect(result.uncoveredSections).toEqual(["Graphs"]);
});

const valid = JSON.stringify({ sections: [section], items: [item] });
const offPage = JSON.stringify({ sections: [section], items: [{ ...item, pages: [1] }] });

it.each([
  [offPage, "sourceQuote"],
  [JSON.stringify({ sections: [section], items: [{ ...item, section: 1 }] }), "zero-based"],
  [JSON.stringify({ sections: [section], items: [{ ...item, pages: [2, 3] }] }), "Cite only pages"],
  [JSON.stringify({ sections: [{ ...section, lastPage: 1 }], items: [item] }), "page range"],
  [JSON.stringify({ sections: [{ ...section, lastPage: 3 }], items: [item] }), "page range"],
] as const)("repairs invalid evidence on the original document (%#)", async (bad, hint) => {
  const llm = new FakeLlm([bad, valid]);
  const result = await extractLectureItems(llm, source, [], "supervision", true);
  expect(result.ungrounded).toEqual([]);
  expect(result.items[0]?.source?.pages).toEqual([2]);
  expect(llm.requests).toHaveLength(2);
  expect(llm.requests[1]!.messages[0]).toEqual(llm.requests[0]!.messages[0]);
  expect(llm.requests[1]!.messages.at(-1)?.content).toContain(hint);
});

it.each([offPage, "invalid JSON"])(
  "shares one retry across JSON and evidence errors (%#)",
  async (bad) => {
    const llm = new FakeLlm([bad, offPage, valid]);
    await expect(extractLectureItems(llm, source, [], "lecture", true)).rejects.toBeInstanceOf(
      LlmOutputError,
    );
    expect(llm.requests).toHaveLength(2);
  },
);

it("reports ungrounded items without a corrective request by default", async () => {
  const llm = new FakeLlm([offPage, valid]);
  const result = await extractLectureItems(llm, source, []);
  expect(result.ungrounded).toEqual(["graph-slope"]);
  expect(llm.requests).toHaveLength(1);
});
