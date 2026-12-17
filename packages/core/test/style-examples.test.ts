import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  generateShortAnswer,
  loadTunables,
  mayUseAsStyleExamples,
  pickStyleExamples,
  styleExampleCount,
  stylePapersFromStore,
  TunableNotSetError,
  type QuestionSpec,
  type StylePaper,
} from "../src/index.js";
import { prepareShortAnswer } from "../src/questions/short-answer.js";

// Synthetic papers only; no real past-paper text.
const paper = (id: string, overrides: Partial<StylePaper> = {}): StylePaper => ({
  id,
  choice: "allow-practice",
  reusePermitted: true,
  resolved: true,
  parts: [
    { id: "Q1(a)", text: `${id} part about circuits`, primaryItemIds: ["ohm"] },
    { id: "Q1(b)", text: `${id} part about diodes`, primaryItemIds: ["diode"] },
  ],
  ...overrides,
});

describe("which papers may be style examples (ADR-0044)", () => {
  it("never selects a paper saved for timed conditions", () => {
    const saved = paper("2024", { choice: "save-for-timed" });
    expect(mayUseAsStyleExamples(saved)).toBe(false);
    expect(pickStyleExamples([saved], ["ohm"], 10)).toEqual([]);
  });

  it("withholds papers with no confirmed choice, unknown reuse rights or unresolved links", () => {
    const { choice: _, ...pending } = paper("pending");
    const { reusePermitted: __, ...unknownRights } = paper("rights");
    const withheld = [
      pending,
      unknownRights,
      paper("refused", { reusePermitted: false }),
      paper("unresolved", { resolved: false }),
    ];
    for (const p of withheld) expect(mayUseAsStyleExamples(p)).toBe(false);
    expect(pickStyleExamples(withheld, ["ohm"], 10)).toEqual([]);
  });

  it("picks only from allowed papers, parts sharing the question's items first", () => {
    const papers = [paper("2023"), paper("2024", { choice: "save-for-timed" }), paper("2022")];
    expect(pickStyleExamples(papers, ["diode"], 3)).toEqual([
      { paperId: "2022", partId: "Q1(b)", text: "2022 part about diodes" },
      { paperId: "2023", partId: "Q1(b)", text: "2023 part about diodes" },
      { paperId: "2022", partId: "Q1(a)", text: "2022 part about circuits" },
    ]);
    expect(pickStyleExamples(papers.toReversed(), ["diode"], 3)).toEqual(
      pickStyleExamples(papers, ["diode"], 3),
    );
    expect(pickStyleExamples(papers, ["diode"], 0)).toEqual([]);
    expect(() => pickStyleExamples(papers, ["diode"], 1.5)).toThrow(RangeError);
  });

  it("reads the count from tunables, which is still TBD (C107)", async () => {
    const tunables = await loadTunables();
    expect(() => styleExampleCount(tunables)).toThrow(TunableNotSetError);
  });
});

describe("papers from the store", () => {
  const part = (id: string, fullText: string | null) => ({
    id,
    question: "Q1",
    label: id,
    text: "short ask",
    share: 0.5,
    marks: null,
    fullText,
  });
  const stored = [
    {
      fileName: "timed.pdf",
      year: 2024,
      reservation: "timed" as const,
      parts: [part("Q1(a)", "t")],
    },
    { fileName: "unset.pdf", year: 2023, reservation: null, parts: [part("Q1(a)", "u")] },
    {
      fileName: "practice.pdf",
      year: 2022,
      reservation: "practice" as const,
      parts: [part("Q1(a)", "kept wording"), part("Q1(b)", null)],
    },
    {
      fileName: "no-text.pdf",
      year: 2021,
      reservation: "practice" as const,
      parts: [part("Q1", null)],
    },
  ];

  it("uses only practice papers' kept wording; timed and unset papers are withheld", () => {
    const papers = stylePapersFromStore(
      stored,
      new Map([["practice.pdf", new Map([["Q1(a)", ["ohm"]]])]]),
    );
    expect(papers.filter(mayUseAsStyleExamples).map((p) => p.id)).toEqual(["practice.pdf"]);
    expect(pickStyleExamples(papers, ["ohm"], 10)).toEqual([
      { paperId: "practice.pdf", partId: "Q1(a)", text: "kept wording" },
    ]);
  });
});

describe("short-answer generation with style examples", () => {
  const item = { id: "ohm", label: "Ohm's law" };
  const spec = {
    version: 1,
    format: "free-text",
    answerType: "text",
    prompt: "A 2 ohm resistor carries 3 A. Find the voltage across it.",
    itemIds: ["ohm"],
    rubric: [{ itemId: "ohm", marks: 1, criteria: "V = IR = 6 V." }],
  } satisfies QuestionSpec;

  it("is unchanged without examples", () => {
    const plain = prepareShortAnswer([item]);
    const empty = prepareShortAnswer([item], { styleExamples: [] });
    expect(empty.request).toEqual(plain.request);
    expect(empty.prompts).toEqual(plain.prompts);
    expect(plain.prompts.map((p) => p.name)).toEqual(["short-answer"]);
  });

  it("sends only the example text, adds the style prompt and records it", async () => {
    const examples = pickStyleExamples([paper("2023")], ["ohm"], 1);
    const prepared = prepareShortAnswer([item], { styleExamples: examples });
    expect(prepared.prompts).toEqual([
      { name: "short-answer", version: 1 },
      { name: "style-examples", version: 1 },
    ]);
    expect(prepared.request.system).toContain("styleExamples");
    const llm = new FakeLlm([JSON.stringify(spec)]);
    await expect(generateShortAnswer(llm, [item], { styleExamples: examples })).resolves.toEqual(
      spec,
    );
    const content = llm.requests[0]!.messages[0]!.content;
    expect(JSON.parse(content)).toEqual({
      items: [item],
      styleExamples: ["2023 part about circuits"],
    });
    expect(content).not.toContain("Q1(a)");
  });
});
