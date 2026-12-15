import { describe, expect, it } from "vitest";
import { checkLectureItems, extractLectureItems, FakeLlm, quoteAppears } from "../src/index.js";

// Synthetic text only.
const lecture = {
  name: "Week 1 Demand.pdf",
  pages: [
    "Week 1: Demand",
    "The law of demand: as price rises,\nquantity demanded falls.",
    "Elasticity measures the re-\nsponsiveness of demand.",
    "Reading list",
  ],
};
const item = (slug: string, section: number, pages: number[], quote: string) => ({
  slug,
  label: slug,
  section,
  subtopic: "demand",
  pages,
  sourceQuote: quote,
  exampleQuestion: "Why?",
  topicId: "demand",
});

describe("quoteAppears", () => {
  it("ignores line breaks, hyphenation and case", () => {
    expect(quoteAppears("elasticity measures the responsiveness", [3], lecture)).toBe(true);
    expect(quoteAppears("As price rises, quantity demanded falls", [2], lecture)).toBe(true);
    expect(quoteAppears("specified", [1], { name: "x", pages: ["speci\uFB01ed"] })).toBe(true);
    expect(
      quoteAppears("the flow utility", [1], { name: "x", pages: ["the \u001dow utility"] }),
    ).toBe(true);
  });

  it("only looks on the cited pages", () => {
    expect(quoteAppears("law of demand", [3], lecture)).toBe(false);
  });
});

describe("checkLectureItems", () => {
  const sections = [
    { title: "Law of demand", firstPage: 2, lastPage: 2 },
    { title: "Elasticity", firstPage: 3, lastPage: 3 },
    { title: "Applications", firstPage: 4, lastPage: 4 },
  ];

  it("builds items with source pointers and flags ungrounded quotes and empty sections", () => {
    const result = checkLectureItems(
      lecture,
      {
        sections,
        items: [
          item("law-of-demand", 0, [2], "the law of demand"),
          item("elasticity", 1, [3], "a sentence that is not there"),
        ],
      },
      new Set(["demand"]),
    );
    expect(result.items.map((i) => i.id)).toEqual([
      "week-1-demand-law-of-demand",
      "week-1-demand-elasticity",
    ]);
    expect(result.items[0]).toMatchObject({
      topicId: "demand",
      source: { fileName: "Week 1 Demand.pdf", pages: [2] },
    });
    expect(result.ungrounded).toEqual(["week-1-demand-elasticity"]);
    expect(result.uncoveredSections).toEqual(["Applications"]);
  });

  it("makes IDs unique and drops unknown topics", () => {
    const result = checkLectureItems(
      lecture,
      {
        sections,
        items: [
          item("demand", 0, [2], "law of demand"),
          { ...item("demand", 0, [2], "law of demand"), topicId: "nope" },
        ],
      },
      new Set(["demand"]),
    );
    expect(result.items.map((i) => i.id)).toEqual([
      "week-1-demand-demand",
      "week-1-demand-demand-2",
    ]);
    expect(result.items[1]!.topicId).toBeUndefined();
  });
});

describe("extractLectureItems", () => {
  it("sends the topics and labelled pages, then checks the reply", async () => {
    const llm = new FakeLlm([
      JSON.stringify({
        sections: [{ title: "Law of demand", firstPage: 2, lastPage: 2 }],
        items: [item("law", 0, [2], "law of demand")],
      }),
    ]);
    const result = await extractLectureItems(llm, lecture, [
      { id: "demand", title: "Demand", summary: "", lectures: [] },
    ]);
    expect(result.ungrounded).toEqual([]);
    const sent = llm.requests[0]!.messages[0]!.content;
    expect(sent).toContain("- demand: Demand");
    expect(sent).toContain("--- page 4 ---");
  });
});
