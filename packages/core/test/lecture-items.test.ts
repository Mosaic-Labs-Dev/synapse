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

  it.each([
    ["<", ">", "≤"],
    [">", "<", "≥"],
    ["≤", "≥", "<"],
    ["≥", "≤", ">"],
    ["<=", ">=", "<"],
    [">=", "<=", ">"],
    ["≮", "≯", "<"],
    ["≫", "≪", ">"],
    ["⩽", "⩾", "<"],
  ])("checks direction and strictness of %s on the cited page", (op, reversed, changed) => {
    const page = { name: "limits", pages: [`x ${op} 0`, `x ${reversed} 0`] };
    expect(quoteAppears(`X\n${op}0`, [1], page)).toBe(true);
    expect(quoteAppears(`x ${reversed} 0`, [1], page)).toBe(false);
    expect(quoteAppears(`x ${changed} 0`, [1], page)).toBe(false);
    expect(quoteAppears("x0", [1], page)).toBe(false);
  });

  it.each([
    ["<", "≤"],
    [">", "≥"],
  ])("recognises a spaced %s= without matching just one half", (op, inclusive) => {
    const page = { name: "limits", pages: [`x ${op}\n= 0`, `x ${inclusive} 0`] };
    expect(quoteAppears(`x ${inclusive} 0`, [1], page)).toBe(true);
    expect(quoteAppears(`x ${op} = 0`, [2], page)).toBe(true);
    expect(quoteAppears(`x ${op}`, [1], page)).toBe(false);
    expect(quoteAppears("= 0", [1], page)).toBe(false);
    expect(quoteAppears("x", [1], page)).toBe(true);
    expect(quoteAppears(inclusive, [2], page)).toBe(false);
  });

  it("keeps equality distinct from inequality", () => {
    const page = { name: "limits", pages: ["x != 0", "x = 0"] };
    expect(quoteAppears("x ≠ 0", [1], page)).toBe(true);
    expect(quoteAppears("x = 0", [1], page)).toBe(false);
    expect(quoteAppears("x != 0", [2], page)).toBe(false);
  });

  it("keeps a factorial attached to its operand and lets a quote start at the equals sign", () => {
    const page = { name: "counting", pages: ["0! = 1", "n! = n(n−1)!", "(n+1)!\n= k"] };
    expect(quoteAppears("0 ≠ 1", [1], page)).toBe(false);
    expect(quoteAppears("0 = 1", [1], page)).toBe(false);
    expect(quoteAppears("0!=1", [1], page)).toBe(true);
    expect(quoteAppears("n ≠ n(n−1)!", [2], page)).toBe(false);
    expect(quoteAppears("= n(n−1)!", [2], page)).toBe(true);
    expect(quoteAppears("(n+1) ≠ k", [3], page)).toBe(false);
    expect(quoteAppears("= k", [3], page)).toBe(true);
  });

  it.each(["!\n=", "\u0338=", "=\u0338", "= \u0338"])("keeps %s distinct from equality", (op) => {
    const page = { name: "limits", pages: [`x ${op} 0`, "x = 0"] };
    expect(quoteAppears("x ≠ 0", [1], page)).toBe(true);
    expect(quoteAppears("x = 0", [1], page)).toBe(false);
    expect(quoteAppears(`x ${op} 0`, [2], page)).toBe(false);
  });

  it.each([
    ["<", "≮"],
    [">", "≯"],
    ["<=", "≰"],
    [">=", "≱"],
  ])("keeps a combining slash on either side of %s", (op, negated) => {
    const page = { name: "limits", pages: [`x \u0338${op} 0`, `x ${op}\u0338 0`] };
    expect(quoteAppears(`x ${negated} 0`, [1], page)).toBe(true);
    expect(quoteAppears(`x ${negated} 0`, [2], page)).toBe(true);
    expect(quoteAppears(`x ${op} 0`, [1, 2], page)).toBe(false);
  });

  it.each([
    ["p − c", "p - c"],
    ["A → B", "A -> B"],
    ["two ∗ words", "two words"],
    ["two ∙ words", "two words"],
    ["two | words", "two words"],
  ])("allows PDF variants of %s without losing comparisons", (printed, plain) => {
    const page = { name: "symbols", pages: [`${printed} < 0`, `${plain} < 0`] };
    expect(quoteAppears(`${plain} < 0`, [1], page)).toBe(true);
    expect(quoteAppears(`${printed} < 0`, [2], page)).toBe(true);
    expect(quoteAppears(`${plain} > 0`, [1], page)).toBe(false);
  });

  it("does not read a right arrow as a greater-than sign", () => {
    const page = { name: "arrows", pages: ["A -> B", "A → B"] };
    expect(quoteAppears("A > B", [1, 2], page)).toBe(false);
  });

  it("keeps numeric signs and decimal points in both directions", () => {
    const page = (text: string) => ({ name: "Limits", pages: [text] });
    expect(quoteAppears("x < 1", [1], page("x < -1"))).toBe(false);
    expect(quoteAppears("x < -1", [1], page("x < 1"))).toBe(false);
    expect(quoteAppears("x < 1", [1], page("x < \u22121"))).toBe(false);
    expect(quoteAppears("x < \u22121", [1], page("x < 1"))).toBe(false);
    expect(quoteAppears("x < 15", [1], page("x < 1.5"))).toBe(false);
    expect(quoteAppears("x < 1.5", [1], page("x < 15"))).toBe(false);
    expect(quoteAppears("x < .5", [1], page("x < 5"))).toBe(false);
  });

  it("does not accept a number that is only part of a longer one", () => {
    const page = (text: string) => ({ name: "Limits", pages: [text] });
    expect(quoteAppears("x < 1", [1], page("x < 1.5"))).toBe(false);
    expect(quoteAppears("x < 1", [1], page("x < 10"))).toBe(false);
    expect(quoteAppears("1 > x", [1], page("-1 > x"))).toBe(false);
    expect(quoteAppears("5 > x", [1], page("1.5 > x"))).toBe(false);
    expect(quoteAppears("x < 1", [1], page("so x < 1 here"))).toBe(true);
    expect(quoteAppears("x", [1], page("x < 10"))).toBe(true);
    expect(quoteAppears("in 2019", [1], page("in 2019 15 students"))).toBe(true);
    expect(quoteAppears("201915", [1], page("in 2019 15 students"))).toBe(false);
  });

  it("still matches the same number however its sign or line is set", () => {
    const page = (text: string) => ({ name: "Limits", pages: [text] });
    expect(quoteAppears("x < -1", [1], page("x < \u22121"))).toBe(true);
    expect(quoteAppears("x < \u2212 1", [1], page("x <\n-1"))).toBe(true);
    expect(quoteAppears("x < 1.5", [1], page("x <\n1.5"))).toBe(true);
    expect(quoteAppears("pages 3-5", [1], page("pages 3\u20135"))).toBe(true);
    expect(quoteAppears("The limit is 2", [1], page("The limit is 2."))).toBe(true);
    expect(quoteAppears("The limit is 2.", [1], page("The limit is 2"))).toBe(true);
    expect(quoteAppears("well-known result", [1], page("well-\nknown result"))).toBe(true);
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

  it("flags only the item whose inequality reverses the cited page", () => {
    const result = checkLectureItems(
      { name: "Limits.pdf", pages: ["x < 0", "x > 0"] },
      {
        sections: [{ title: "Signs", firstPage: 1, lastPage: 2 }],
        items: [item("correct", 0, [1], "x < 0"), item("reversed", 0, [2], "x < 0")],
      },
      new Set(),
    );
    expect(result.ungrounded).toEqual(["limits-reversed"]);
  });

  it("flags an item whose number lost its sign or decimal point", () => {
    const result = checkLectureItems(
      { name: "Limits.pdf", pages: ["x < -1", "x < 1.5"] },
      {
        sections: [{ title: "Bounds", firstPage: 1, lastPage: 2 }],
        items: [
          item("signed", 0, [1], "x < -1"),
          item("unsigned", 0, [1], "x < 1"),
          item("decimal", 0, [2], "x < 1.5"),
          item("joined", 0, [2], "x < 15"),
        ],
      },
      new Set(),
    );
    expect(result.ungrounded).toEqual(["limits-unsigned", "limits-joined"]);
  });

  it("requires a quote match on at least one in-range cited page", () => {
    const missing = lecture.pages.length + 1;
    const result = checkLectureItems(
      lecture,
      {
        sections,
        items: [
          item("mixed", 0, [missing, 2], "law of demand"),
          item("outside", 0, [missing], lecture.pages[0]!),
        ],
      },
      new Set(),
    );
    expect(result.items[0]!.source?.pages).toEqual([2]);
    expect(result.ungrounded).toEqual(["week-1-demand-outside"]);
  });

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

it.each([
  ["3 types of market", "- 3 types of market", true],
  ["2 marks each", "Section B – 2 marks each", true],
  ["in 2019", "in 2019, 15 students", true],
  ["x = 1", "x = 1, 2 or 3", true],
  ["x < 1", "x < 1. 5 students follow", true],
  [".5 > x", "1.5 > x", false],
  ["-.5 > x", "-1.5 > x", false],
  [".5 > x", "-.5 > x", false],
  ["x < 1", "x < - 1", false],
  ["x = 15", "x = 1·5", false],
] as const)("checks numeric boundaries for %s in %s", (quote, text, expected) => {
  expect(quoteAppears(quote, [1], { name: "Numbers", pages: [text] })).toBe(expected);
});
