import { FakeLlm, type UploadedDocument } from "../../../src/index.js";

// Original synthetic page text and scripted replies, MIT (see README.md).
const uploads = {
  second: {
    name: "L2.pdf",
    pages: [
      "Lecture 2 — Cuboids",
      "Base area\nTo find the area of a rectangle, multiply its length by its width.",
      "Volume\nTo calculate a cuboid's volume, first find the area of its rectangular base. Multiply that area by the height.",
    ],
  },
  paper: {
    name: "Exam.pdf",
    pages: [
      "Measuring boxes — Examination 2025\nSection A. Answer both parts.\n" +
        "1. A cuboid measures 6 cm long, 4 cm wide and 3 cm high.\n" +
        "(a) Find the area of its base. [1 mark]\n(b) Calculate its volume. [2 marks]",
    ],
  },
  outline: {
    name: "Outline.pdf",
    pages: [
      "Measuring boxes — Syllabus 2025–26\n" +
        "Lecture 1 — Rectangles: calculate area from side lengths.\n" +
        "Lecture 2 — Cuboids: calculate volume from base area and height.\n" +
        "Assessment: one written paper.",
    ],
  },
  first: {
    name: "L1.pdf",
    pages: [
      "Lecture 1 — Rectangles",
      "Area\nThe area of a rectangle is its length times its width. Use square units.",
    ],
  },
} satisfies Record<string, UploadedDocument>;

const replies = [
  // Classifications in upload order.
  {
    kind: "lecture",
    title: "Cuboids",
    description: "Volume of a cuboid",
    year: null,
    number: 2,
    numberEnd: null,
    confidence: 1,
    reason: "The heading says Lecture 2.",
  },
  {
    kind: "past-paper",
    title: "Measuring boxes",
    description: "Exam with two parts",
    year: 2025,
    number: null,
    numberEnd: null,
    confidence: 1,
    reason: "The 2025 examination gives marks for both parts.",
  },
  {
    kind: "syllabus",
    title: "Measuring boxes",
    description: "Course outline",
    year: 2025,
    number: null,
    numberEnd: null,
    confidence: 1,
    reason: "The syllabus lists the lectures and assessment.",
  },
  {
    kind: "lecture",
    title: "Rectangles",
    description: "Area of a rectangle",
    year: null,
    number: 1,
    numberEnd: null,
    confidence: 1,
    reason: "The heading says Lecture 1.",
  },
  {
    courseTitle: "Measuring boxes",
    academicYear: "2025–26",
    examFormat: "one written paper",
    topics: [
      {
        id: "rectangles",
        title: "Rectangles",
        summary: "calculate area from side lengths",
        lectures: ["Lecture 1"],
      },
      {
        id: "cuboids",
        title: "Cuboids",
        summary: "calculate volume from base area and height",
        lectures: ["Lecture 2"],
      },
    ],
  },
  // Extract in lecture order. Lecture 2 revisits the first skill.
  {
    sections: [{ title: "Area", firstPage: 2, lastPage: 2 }],
    items: [
      {
        slug: "area",
        label: "Area of a rectangle",
        section: 0,
        subtopic: "Area",
        pages: [2],
        sourceQuote: "The area of a rectangle is its length times its width.",
        exampleQuestion: "What is the area of a rectangle measuring 2 m by 5 m?",
        topicId: "rectangles",
      },
    ],
  },
  {
    sections: [
      { title: "Base area", firstPage: 2, lastPage: 2 },
      { title: "Volume", firstPage: 3, lastPage: 3 },
    ],
    items: [
      {
        slug: "base",
        label: "Rectangle area",
        section: 0,
        subtopic: "Base area",
        pages: [2],
        sourceQuote: "To find the area of a rectangle, multiply its length by its width.",
        exampleQuestion: "A rectangular base is 7 cm by 3 cm. What is its area?",
        topicId: "rectangles",
      },
      {
        slug: "volume",
        label: "Volume of a cuboid",
        section: 1,
        subtopic: "Volume",
        pages: [3],
        sourceQuote:
          "To calculate a cuboid's volume, first find the area of its rectangular base. Multiply that area by the height.",
        exampleQuestion:
          "A cuboid has a base area of 5 cm² and a height of 2 cm. What is its volume?",
        topicId: "cuboids",
      },
    ],
  },
  // Merge judgement, then proposed links for each lecture (C20, C47).
  {
    decisions: [
      { itemId: "l2-base", sameAs: "l1-area", reason: "Both ask for length times width." },
    ],
  },
  { links: [] },
  {
    links: [
      {
        from: "l1-area",
        to: "l2-volume",
        confidence: 0.95,
        source: "stated",
        evidence:
          "To calculate a cuboid's volume, first find the area of its rectangular base. Multiply that area by the height.",
        ambiguous: false,
        reason: "Lecture 2 explicitly calls for the rectangular base area first.",
      },
    ],
  },
  // Paper structure and item tags refer to the surviving IDs.
  {
    sections: [{ name: "A", choose: null, questionNumbers: ["1"] }],
    questions: [
      {
        number: "1",
        share: 1,
        parts: [
          {
            label: "a",
            text: "Find the area of its base.",
            marks: 1,
            starts: "(a) Find the",
            ends: "[1 mark]",
          },
          {
            label: "b",
            text: "Calculate its volume.",
            marks: 2,
            starts: "(b) Calculate its",
            ends: "[2 marks]",
          },
        ],
      },
    ],
  },
  {
    parts: [
      { partId: "Q1(a)", primary: ["l1-area"], secondary: [] },
      { partId: "Q1(b)", primary: ["l2-volume"], secondary: ["l1-area"] },
    ],
  },
];

export function geometryCourse() {
  const files = structuredClone(uploads);
  return {
    files,
    documents: Object.values(files),
    llm: new FakeLlm(replies.map((reply) => JSON.stringify(reply))),
    replyCount: replies.length,
  };
}
