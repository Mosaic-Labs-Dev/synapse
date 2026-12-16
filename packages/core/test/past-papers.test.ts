import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  itemSharesFrom,
  partsFrom,
  readPastPaper,
  tagsForPart,
  type Item,
} from "../src/index.js";

// Synthetic text only.
const question = (
  number: string,
  share: number,
  parts: { label: string; marks: number | null }[],
) => ({ number, share, parts: parts.map((p) => ({ ...p, text: `ask ${p.label}` })) });

describe("partsFrom", () => {
  it("splits a question's share by printed marks", () => {
    const parts = partsFrom({
      sections: [],
      questions: [
        question("1", 0.25, [
          { label: "a", marks: 5 },
          { label: "b", marks: 15 },
        ]),
      ],
    });
    expect(parts.map((p) => [p.id, p.share])).toEqual([
      ["Q1(a)", 0.0625],
      ["Q1(b)", 0.1875],
    ]);
  });

  it("strips brackets the model put around labels", () => {
    const parts = partsFrom({
      sections: [],
      questions: [
        question("3", 0.5, [
          { label: "(a)", marks: null },
          { label: "b(ii)", marks: null },
        ]),
      ],
    });
    expect(parts.map((p) => p.id)).toEqual(["Q3(a)", "Q3(b)(ii)"]);
  });

  it("splits equally when no marks are printed (C68)", () => {
    const parts = partsFrom({
      sections: [],
      questions: [
        question("2", 0.3, [
          { label: "a", marks: null },
          { label: "b", marks: 4 },
          { label: "c", marks: null },
        ]),
      ],
    });
    for (const p of parts) expect(p.share).toBeCloseTo(0.1);
  });
});

describe("tagsForPart", () => {
  it("compares primary sets in either order even when one row repeats an ID", () => {
    const pair = { partId: "Q1", primary: ["a", "b"], secondary: [] };
    const single = { partId: "Q1", primary: ["a", "a"], secondary: [] };
    for (const rows of [
      [pair, single],
      [single, pair],
    ]) {
      expect(tagsForPart("Q1", rows)).toEqual({ partId: "Q1", primary: [], secondary: [] });
    }
  });

  it("deduplicates both lists and gives primary precedence before comparison", () => {
    const clean = { partId: "Q1", primary: ["a"], secondary: ["b"] };
    const repeated = { partId: "Q1", primary: ["a", "a"], secondary: ["a", "b", "b"] };
    expect(tagsForPart("Q1", [repeated, clean])).toEqual(clean);
  });
});

describe("itemSharesFrom", () => {
  it.each(Object.getOwnPropertyNames(Object.prototype))(
    "keeps %s as a numeric primary share across parts and a JSON round trip",
    (id) => {
      const parts = [
        { id: "Q1", question: "1", label: "", text: "Area?", share: 0.5 },
        { id: "Q2", question: "2", label: "", text: "Volume?", share: 0.5 },
      ];
      const shares = itemSharesFrom(parts, [
        { partId: "Q1", primary: [id], secondary: ["unit"] },
        { partId: "Q2", primary: [id, "volume"], secondary: ["unit"] },
      ]);

      for (const totals of [shares, JSON.parse(JSON.stringify(shares))]) {
        expect(Object.hasOwn(totals, id)).toBe(true);
        expect(totals[id]).toBe(0.75);
        expect(totals.volume).toBe(0.25);
        expect(Object.hasOwn(totals, "unit")).toBe(false);
      }
    },
  );

  it("never reads an inherited property as a secondary-only item's share", () => {
    const shares = itemSharesFrom(
      [{ id: "Q", question: "Q", label: "", text: "Area?", share: 1 }],
      [{ partId: "Q", primary: ["area"], secondary: ["constructor"] }],
    );
    expect(shares["constructor"]).toBeUndefined();
    expect(JSON.stringify(shares)).toBe('{"area":1}');
  });

  it("gives a part's share to its primary items only, split equally (C36)", () => {
    const parts = [
      { id: "Q1(a)", question: "1", label: "a", text: "", share: 0.2 },
      { id: "Q1(b)", question: "1", label: "b", text: "", share: 0.1 },
    ];
    const shares = itemSharesFrom(parts, [
      { partId: "Q1(a)", primary: ["x", "y"], secondary: ["z"] },
      { partId: "Q1(b)", primary: ["x"], secondary: [] },
    ]);
    expect(shares.x).toBeCloseTo(0.2);
    expect(shares.y).toBeCloseTo(0.1);
    expect(shares.z).toBeUndefined();
  });
});

describe("readPastPaper", () => {
  const items: Item[] = [
    { id: "diode", label: "Diode" },
    { id: "rms", label: "RMS" },
  ];

  it("counts equivalent tag sets once and ignores rows for parts never supplied", async () => {
    const llm = new FakeLlm([
      JSON.stringify({
        sections: [],
        questions: [question("1", 1, [{ label: "a", marks: 1 }])],
      }),
      JSON.stringify({
        parts: [
          { partId: "Q1(a)", primary: ["diode", "rms"], secondary: [] },
          { partId: "Q1(a)", primary: ["rms", "diode", "diode"], secondary: ["rms"] },
          { partId: "Q2", primary: ["unknown"], secondary: [] },
        ],
      }),
    ]);
    const result = await readPastPaper(llm, { name: "Exam.pdf", pages: ["Q1"] }, null, items);
    expect(result.tags).toEqual([{ partId: "Q1(a)", primary: ["diode", "rms"], secondary: [] }]);
    expect(result.itemShares).toEqual({ diode: 0.5, rms: 0.5 });
    expect(result.rejectedTags).toEqual([]);
    expect(result.unmapped).toEqual([]);
  });

  it("reads the structure, tags parts, drops unknown items and flags unmapped parts", async () => {
    const llm = new FakeLlm([
      JSON.stringify({
        sections: [{ name: "A", choose: null, questionNumbers: ["1"] }],
        questions: [
          question("1", 1, [
            { label: "a", marks: 10 },
            { label: "b", marks: 10 },
          ]),
        ],
      }),
      JSON.stringify({
        parts: [
          { partId: "Q1(a)", primary: ["rms", "nope"], secondary: ["diode"] },
          { partId: "Q1(b)", primary: [], secondary: [] },
        ],
      }),
    ]);
    const result = await readPastPaper(llm, { name: "2024.pdf", pages: ["Q1"] }, 2024, items);
    expect(result.tags[0]).toEqual({ partId: "Q1(a)", primary: ["rms"], secondary: ["diode"] });
    expect(result.rejectedTags).toEqual([{ partId: "Q1(a)", itemId: "nope" }]);
    expect(result.unmapped).toEqual(["Q1(b)"]);
    expect(result.itemShares).toEqual({ rms: 0.5 });
  });
});
