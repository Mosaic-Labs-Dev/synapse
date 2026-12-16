import { expect, it } from "vitest";
import { extractMap } from "../src/extraction/extract.js";
import { checkLectureItems } from "../src/extraction/lecture-items.js";
import { FakeLlm } from "../src/llm/fake-llm.js";
import { studyTree } from "../src/map/study-tree.js";
import { CourseMap, emptyMap } from "../src/map/types.js";

it.each([true, false])("keeps nested groups from the upload (outline = %s)", async (outline) => {
  const lecture = { name: "Notes.pdf", pages: ["A, B, C, D, E, F. A partial order is reflexive."] };
  const files = outline ? [lecture, { name: "Outline.pdf", pages: ["A"] }] : [lecture];
  const topic = { id: "topic", title: "A", summary: "", lectures: [lecture.name] };
  const model = new FakeLlm(
    [
      ...files.map((file) => ({
        kind: file === lecture ? "lecture" : "syllabus",
        title: file.name,
        description: "",
        year: null,
        number: null,
        numberEnd: null,
        confidence: 1,
        reason: "",
      })),
      ...(outline
        ? [{ courseTitle: "Sample", academicYear: null, examFormat: null, topics: [topic] }]
        : []),
      {
        sections: [{ title: "B", firstPage: 1, lastPage: 1 }],
        items: [
          {
            section: 0,
            slug: "fact",
            label: "Reflexivity",
            topicId: outline ? topic.id : null,
            topicPath: ["C", "D", "E"],
            subtopic: "F",
            pages: [1],
            sourceQuote: "A partial order is reflexive.",
            exampleQuestion: "Is a partial order reflexive?",
          },
        ],
      },
      { links: [] },
      ...(!outline ? [{ courseTitle: "Sample", topics: [{ ...topic, index: 0 }] }] : []),
    ].map((response) => JSON.stringify(response)),
  );
  const course = await extractMap(model, files, emptyMap(), { confirmInferred: async () => true });
  expect(course.items[0]).toMatchObject({
    id: "notes-fact",
    topicId: outline ? "topic" : "a",
    topicPath: ["A", "B", "C", "D", "E", "F"],
    source: { fileName: lecture.name, pages: [1] },
    sourceQuote: "A partial order is reflexive.",
  });
  expect(studyTree(course, []).get("notes-fact")?.ancestors).toEqual(
    ["A", "B", "C", "D", "E", "F"].map((label) => ({
      label,
      total: 1,
      tested: 0,
      meanScore: null,
    })),
  );
});

it("leaves old replies intact and does not pad a shallow branch", () => {
  const sourceQuote = "One fact";
  const item = {
    section: 0,
    slug: "one",
    label: "Fact",
    subtopic: "First",
    pages: [1],
    sourceQuote,
    exampleQuestion: "Which fact?",
    topicId: null,
  };
  const { items } = checkLectureItems(
    { name: "Notes", pages: [sourceQuote] },
    {
      sections: [{ title: "First", firstPage: 1, lastPage: 1 }],
      items: [item, { ...item, topicPath: [] }],
    },
    new Set(),
  );
  expect(items[0]).not.toHaveProperty("topicPath");
  expect(items[1]?.topicPath).toEqual(["First"]);
});

it("counts each leaf once and keeps untested branches separate from zero grades", () => {
  const map = CourseMap.parse({
    items: [
      { id: "a", label: "One", topicId: "first", topicPath: ["X", "Y", "Z"] },
      { id: "b", label: "Two", topicId: "first", topicPath: ["X", "Y"] },
      { id: "c", label: "Three", topicId: "first", topicPath: ["X", "Z"] },
      { id: "d", label: "Four", topicId: "second", topicPath: ["X", "Y"] },
    ],
    edges: [],
  });
  const grades = [
    { itemId: "a", score: 1 },
    { itemId: "a", score: 0 },
    { itemId: "b", score: 0.5 },
    { itemId: "missing", score: 1 },
  ];
  const tree = studyTree(map, grades);
  expect(tree.size).toBe(4);
  expect(tree.get("a")).toMatchObject({
    attempts: 2,
    lastScore: 0,
    ancestors: [
      { label: "X", total: 3, tested: 2, meanScore: 0.25 },
      { label: "Y", total: 2, tested: 2, meanScore: 0.25 },
      { label: "Z", total: 1, tested: 1, meanScore: 0 },
    ],
  });
  expect(tree.get("c")?.ancestors.at(-1)?.meanScore).toBeNull();
  expect(tree.get("d")?.ancestors[0]?.tested).toBe(0);
  expect(studyTree(map, []).get("a")).toMatchObject({ attempts: 0, lastScore: null });
});

it("retains alternative prerequisites and co-study relations independently of old topic labels", () => {
  const map = CourseMap.parse({
    items: [
      { id: "a", label: "One" },
      { id: "b", label: "Two" },
      { id: "c", label: "Three", topicId: "unit", subtopic: "part" },
    ],
    edges: ["a", "b"].map((from) => ({
      from,
      to: "c",
      source: "inferred",
      confidence: 0.5,
      ambiguous: true,
      anyOfGroup: "alternatives",
    })),
    learnTogether: [{ itemIds: ["a", "b"] }],
  });
  const tree = studyTree(map, []);
  expect(tree.get("c")).toMatchObject({ path: ["unit", "part"], prerequisites: map.edges });
  expect(tree.get("a")).toMatchObject({ path: [], prerequisites: [], learnTogether: ["b"] });
  expect(tree.get("b")?.learnTogether).toEqual(["a"]);
});

it("uses diagram text from the cited lecture page only", () => {
  const item = {
    section: 0,
    slug: "scale",
    label: "Reading the scale",
    topicPath: [],
    subtopic: "Distances",
    pages: [1],
    sourceQuote: "Read the scale.",
    exampleQuestion: "How wide is a square?",
    topicId: null,
  };
  const visualQuote = "Each large division spans ten units.";
  const { items } = checkLectureItems(
    { name: "Notes", pages: ["Read the scale. " + visualQuote, "Do not import this caption."] },
    {
      sections: [{ title: "Axes", firstPage: 1, lastPage: 2 }],
      items: [
        { ...item, visualQuote },
        { ...item, visualQuote: "Do not import this caption." },
      ],
    },
    new Set(),
  );
  expect(items[0]?.visualQuote).toBe(visualQuote);
  expect(items[1]?.visualQuote).toBeUndefined();
});
