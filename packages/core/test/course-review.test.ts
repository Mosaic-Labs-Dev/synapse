// Reviewing a saved course after it is built (#539, ADR-0151).
import { describe, expect, it } from "vitest";
import { applyCourseReview, courseReview } from "../src/index.js";

function record() {
  return {
    map: {
      items: [
        { id: "area", label: "Area", extra: 1 },
        { id: "volume", label: "Volume" },
      ],
      edges: [],
    },
    learner: { studentId: "dev" },
    extraction: {
      files: [
        { fileName: "L1.pdf", kind: "lecture", year: null, number: 1 },
        { fileName: "Exam.pdf", kind: "past-paper", year: 2024, number: null },
      ],
      papers: [
        {
          fileName: "Exam.pdf",
          year: 2024,
          parts: [
            { id: "Q1(a)", question: "1", label: "a", text: "Find the area.", share: 0.5 },
            { id: "Q1(b)", question: "1", label: "b", text: "Find the volume.", share: 0.5 },
          ],
          tags: [
            { partId: "Q1(a)", primary: ["area"], secondary: [], guessed: true },
            { partId: "Q1(b)", primary: ["volume"], secondary: ["area"] },
          ],
          unmapped: [],
          rejectedTags: [],
          itemShares: { area: 0.5, volume: 0.5 },
        },
      ],
    },
  };
}

describe("courseReview", () => {
  it("lists guessed parts, topics and papers with no timed choice", () => {
    expect(courseReview(record())).toEqual({
      guesses: [{ fileName: "Exam.pdf", partId: "Q1(a)", text: "Find the area.", itemId: "area" }],
      items: [
        { id: "area", label: "Area" },
        { id: "volume", label: "Volume" },
      ],
      papers: [{ fileName: "Exam.pdf", year: 2024, reservation: null }],
      offSyllabus: [],
    });
  });

  it("flags parts that match no topic as likely off syllabus", () => {
    const updated = applyCourseReview(record(), {
      tags: [{ fileName: "Exam.pdf", partId: "Q1(a)", itemId: null }],
    });
    expect(courseReview(updated)!.offSyllabus).toEqual([
      { fileName: "Exam.pdf", partId: "Q1(a)", text: "Find the area." },
    ]);
  });

  it("gives null for a record that holds no course", () => {
    expect(courseReview({ hello: 1 })).toBeNull();
  });
});

describe("applyCourseReview", () => {
  it("replaces a guess, recomputes shares and keeps every other field", () => {
    const original = record();
    const updated = applyCourseReview(original, {
      tags: [{ fileName: "Exam.pdf", partId: "Q1(a)", itemId: "volume" }],
      reservations: [{ fileName: "Exam.pdf", reservation: "timed" }],
    }) as ReturnType<typeof record>;
    const paper = updated.extraction.papers[0]!;
    expect(paper.tags[0]).toEqual({ partId: "Q1(a)", primary: ["volume"], secondary: [] });
    expect(paper.itemShares).toEqual({ volume: 1 });
    expect(paper.unmapped).toEqual([]);
    expect(updated.extraction.files[1]).toMatchObject({ reservation: "timed" });
    expect(updated.map.items[0]).toEqual({ id: "area", label: "Area", extra: 1 });
    expect(updated.learner).toEqual({ studentId: "dev" });
    expect(courseReview(updated)!.guesses).toEqual([]);
    // The input is not changed.
    expect(original).toEqual(record());
  });

  it("leaves a part with no topic as a gap", () => {
    const updated = applyCourseReview(record(), {
      tags: [{ fileName: "Exam.pdf", partId: "Q1(a)", itemId: null }],
    }) as ReturnType<typeof record>;
    expect(updated.extraction.papers[0]!.unmapped).toEqual(["Q1(a)"]);
    expect(updated.extraction.papers[0]!.itemShares).toEqual({ volume: 0.5 });
  });

  it.each([
    [
      "a part that is not a guess",
      { tags: [{ fileName: "Exam.pdf", partId: "Q1(b)", itemId: null }] },
    ],
    ["an unknown topic", { tags: [{ fileName: "Exam.pdf", partId: "Q1(a)", itemId: "nope" }] }],
    [
      "the same part twice",
      {
        tags: [
          { fileName: "Exam.pdf", partId: "Q1(a)", itemId: "area" },
          { fileName: "Exam.pdf", partId: "Q1(a)", itemId: null },
        ],
      },
    ],
    [
      "a file that is not a past paper",
      { reservations: [{ fileName: "L1.pdf", reservation: "timed" as const }] },
    ],
  ])("refuses %s", (_, answers) => {
    expect(applyCourseReview(record(), answers)).toBeNull();
  });
});
