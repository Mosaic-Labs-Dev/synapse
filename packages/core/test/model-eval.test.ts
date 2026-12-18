import { describe, expect, it } from "vitest";
import {
  EvaluatedModelEntry,
  failedExtractionChecks,
  findSpan,
  formatEvalSummary,
  formatSensitivityReport,
  loadModelEvalFixtures,
  markingAgreement,
  matchReferenceItems,
  ModelEvalResult,
  runModelEval,
  scoreExtraction,
  TruncatedReplyError,
  type EvaluatedModels,
  type LlmClient,
  type LlmRequest,
  type LlmResponse,
  type ModelEvalFixtures,
  type RubricPart,
} from "../src/index.js";
import { loadPrompt } from "../src/prompts/prompts.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

const SHORT_ANSWER = loadPrompt("short-answer", 1).text;
const JUDGE = loadPrompt("eval-reference-answer", 1).text;
const usage = { inputTokens: 10, outputTokens: 5, reasoningTokens: 2 };

describe("fixture cases", () => {
  it("load, pass their own checks and have the documented sizes", async () => {
    const { fixtures, sha256 } = await loadModelEvalFixtures();
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    const [course] = fixtures.extraction;
    expect(failedExtractionChecks(course!.reference)).toHaveLength(16);
    expect(fixtures.questionWriting).toHaveLength(6);
    const parts = fixtures.marking.flatMap((q) => q.answers.flatMap((a) => a.reference));
    expect(fixtures.marking.flatMap((q) => q.answers)).toHaveLength(14);
    expect(parts).toHaveLength(25);
    // ADR-0159 follow-through: both kinds are present.
    expect(parts.filter((p) => p.carriedFrom)).toHaveLength(2);
  });

  it("score a perfect extraction as passing every check", async () => {
    const { fixtures } = await loadModelEvalFixtures();
    const course = fixtures.extraction[0]!;
    const items = course.reference.items.map((ref) => ({
      id: `x-${ref.id}`,
      label: ref.label,
      sourceQuote: ref.anchors[0]!,
    }));
    const edges = course.reference.edges.map((e) => ({
      from: `x-${e.from}`,
      to: `x-${e.to}`,
      confidence: 1,
      source: "stated" as const,
    }));
    const checks = scoreExtraction({ items, edges }, course.documents, course.reference);
    expect(checks.every((c) => c.passed)).toBe(true);
  });
});

describe("extraction scoring", () => {
  const documents = [
    {
      name: "L.pdf",
      pages: [
        "Rearranging gives v = u + at. Substituting v = u + at into this gives s = ut + at²/2.",
      ],
    },
  ];
  const reference = {
    items: [
      { id: "v", anchors: ["Rearranging gives v = u + at."] },
      { id: "s", anchors: ["Substituting v = u + at into this gives s = ut + at²/2."] },
    ],
    edges: [{ from: "v", to: "s" }],
    nonEdges: [{ a: "v", b: "s" }],
  };

  it("matches by position, so a short quote matches only where it first appears", () => {
    const map = { items: [{ id: "a", label: "A", sourceQuote: "v = u + at" }] };
    const matches = matchReferenceItems(map, documents, reference);
    expect([...matches.get("v")!]).toEqual(["a"]);
    expect([...matches.get("s")!]).toEqual([]);
    expect(findSpan(documents[0]!.pages, "not in the text")).toBeNull();
  });

  it("accepts a path for a link, and fails a non-link when the two ideas are joined", () => {
    const items = [
      { id: "a", label: "A", sourceQuote: "Rearranging gives v = u + at." },
      { id: "mid", label: "M", sourceQuote: "unrelated" },
      { id: "b", label: "B", sourceQuote: "s = ut + at²/2" },
    ];
    const edge = (from: string, to: string) => ({
      from,
      to,
      confidence: 1,
      source: "inferred" as const,
    });
    const viaPath = scoreExtraction(
      { items, edges: [edge("a", "mid"), edge("mid", "b")] },
      documents,
      reference,
    );
    expect(viaPath.map((c) => c.passed)).toEqual([true, true, true, true]);
    const direct = scoreExtraction({ items, edges: [edge("a", "b")] }, documents, reference);
    expect(direct.find((c) => c.kind === "non-edge")!.passed).toBe(false);
  });
});

describe("marking agreement", () => {
  const rubric: RubricPart[] = [
    { itemId: "p1", marks: 2, criteria: "one" },
    { itemId: "p2", marks: 3, criteria: "two" },
  ];
  const mark = (itemId: string, score: number, extra: object = {}) => ({
    itemId,
    score,
    markingConfidence: 1,
    feedback: "ok",
    ...extra,
  });

  it("compares whole marks, and reports verdicts apart from marks", () => {
    const parts = markingAgreement(
      {
        parts: [
          mark("p1", 0.5, { retrieval: "slip" }),
          mark("p2", 0.98, { retrieval: "recalled", carriedFrom: "p1" }),
        ],
      },
      rubric,
      [
        { itemId: "p1", marks: 1, retrieval: "slip" },
        { itemId: "p2", marks: 3, carriedFrom: "p1" },
      ],
    );
    expect(parts).toEqual([
      { itemId: "p1", reference: 1, model: 1, agrees: true, retrievalAgrees: true },
      { itemId: "p2", reference: 3, model: 3, agrees: true, carriedFromAgrees: true },
    ]);
  });

  it("fails every part when the marking call failed", () => {
    const parts = markingAgreement(null, rubric, [
      { itemId: "p1", marks: 0 },
      { itemId: "p2", marks: 0 },
    ]);
    expect(parts.every((p) => !p.agrees && p.model === null)).toBe(true);
  });
});

// A fake provider that answers each core step by its system prompt. Extraction
// goes to the scripted geometry replay.
function fakeProvider(extraction: LlmClient): LlmClient {
  return {
    async complete(request: LlmRequest): Promise<LlmResponse> {
      const system = request.system ?? "";
      const input = () => JSON.parse(request.messages[0]!.content);
      const reply = (value: unknown): LlmResponse => ({ text: JSON.stringify(value), usage });
      if (system.startsWith(SHORT_ANSWER)) {
        const items = input() as { id: string; label: string }[];
        return reply({
          version: 1,
          format: "free-text",
          answerType: "text",
          prompt: `Explain ${items.map((i) => i.label).join(" and ")}.`,
          itemIds: items.map((i) => i.id),
          rubric: items.map((i) => ({ itemId: i.id, marks: 1, criteria: `States ${i.label}.` })),
        });
      }
      if (system.startsWith("Review a draft question")) {
        return reply({
          answerable: true,
          answerHidden: true,
          rubricCorrect: true,
          testsEveryItem: true,
          requiresOnlyChosenItems: true,
        });
      }
      if (system.startsWith(JUDGE)) return reply({ answerable: true, answer: "REFERENCE" });
      if (system.startsWith("Mark the student's free-text answer")) {
        const { answer, rubric } = input() as { answer: string; rubric: { itemId: string }[] };
        if (answer === "CUT OFF") throw new TruncatedReplyError("cut off");
        const parts = rubric.map(({ itemId }, i) => {
          const base = { itemId, markingConfidence: 1, feedback: "Marked." };
          if (answer === "SLIP") {
            return i === 0
              ? { ...base, score: 0.5, retrieval: "slip" }
              : { ...base, score: 1, retrieval: "recalled", carriedFrom: rubric[0]!.itemId };
          }
          const full = ["REFERENCE", "CREDITED", "ALL RIGHT"].includes(answer);
          return { ...base, score: full ? 1 : 0 };
        });
        return reply({ parts });
      }
      return extraction.complete(request);
    },
  };
}

function testFixtures(documents: { name: string; pages: string[] }[]): ModelEvalFixtures {
  const item = (id: string) => ({ id, label: `Idea ${id}`, sourceQuote: `Quote ${id}.` });
  return {
    extraction: [
      {
        id: "geometry",
        documents,
        reference: {
          items: [
            {
              id: "area",
              label: "Area",
              anchors: ["The area of a rectangle is its length times its width."],
            },
            { id: "volume", label: "Volume", anchors: ["Multiply that area by the height."] },
            { id: "units", label: "Units", anchors: ["Use square units."] },
          ],
          edges: [{ from: "area", to: "volume", why: "Stated." }],
          nonEdges: [{ a: "units", b: "volume", why: "Not linked." }],
        },
      },
    ],
    questionWriting: [
      { id: "good", items: [item("a")], sourcePassage: "Quote a.", wrongAnswer: "WRONG" },
      { id: "lenient", items: [item("b")], sourcePassage: "Quote b.", wrongAnswer: "CREDITED" },
    ],
    marking: [
      {
        id: "two-step",
        question: {
          version: 1,
          format: "free-text",
          answerType: "text",
          prompt: "Do both steps.",
          itemIds: ["p1", "p2"],
          rubric: [
            { itemId: "p1", marks: 2, criteria: "Step one." },
            { itemId: "p2", marks: 2, criteria: "Step two." },
          ],
        },
        answers: [
          {
            id: "right",
            answer: "ALL RIGHT",
            reference: [
              { itemId: "p1", marks: 2 },
              { itemId: "p2", marks: 2 },
            ],
            why: "Both right.",
          },
          {
            id: "slip",
            answer: "SLIP",
            reference: [
              { itemId: "p1", marks: 1, retrieval: "slip" },
              { itemId: "p2", marks: 2, carriedFrom: "p1", retrieval: "recalled" },
            ],
            why: "Follow-through.",
          },
          {
            id: "cut-off",
            answer: "CUT OFF",
            reference: [
              { itemId: "p1", marks: 2 },
              { itemId: "p2", marks: 2 },
            ],
            why: "The call is cut off.",
          },
        ],
      },
    ],
  };
}

describe("runModelEval", () => {
  it("runs each task through core, scores it and reports the EVALUATED_MODELS shape", async () => {
    const { documents, llm: extraction } = geometryCourse();
    const result = await runModelEval({
      provider: "anthropic",
      model: "test-model",
      llm: fakeProvider(extraction),
      fixtures: testFixtures(documents),
      fixturesSha256: "0".repeat(64),
      effort: "provider default",
      now: new Date("2026-12-18T10:00:00Z"),
    });
    expect(ModelEvalResult.parse(result)).toEqual(result);
    expect(EvaluatedModelEntry.parse(result.entry)).toEqual(result.entry);
    const shipped: EvaluatedModels = { anthropic: [result.entry], openai: [] };
    expect(shipped.anthropic[0]!.runDate).toBe("2026-12-18");

    // Extraction: area, volume and the link pass; units and its non-link fail.
    expect(result.tasks.extraction).toMatchObject({ passed: 3, total: 5 });
    // Question writing: the lenient rubric credits a known wrong answer.
    expect(result.tasks.questionWriting.cases.map((c) => c.passed)).toEqual([true, false]);
    expect(result.tasks.questionWriting.cases[1]).toMatchObject({
      fullForReference: true,
      zeroForWrong: false,
    });
    // Marking: the cut-off call fails both of its parts.
    expect(result.tasks.marking).toMatchObject({ passed: 4, total: 6 });
    expect(result.tasks.marking.cases[2]).toMatchObject({ error: "truncated", passed: 0 });
    expect(result.markingDiagnostics).toEqual({
      retrieval: { agreed: 2, total: 2 },
      carriedFrom: { agreed: 1, total: 1 },
    });
    expect(result.entry.passRates).toEqual({
      extraction: 0.6,
      questionWriting: 0.5,
      marking: 4 / 6,
    });

    expect(result.usage.marking).toMatchObject({ calls: 3, truncatedCalls: 1, failedCalls: 0 });
    expect(result.usage.judge.reasoningTokens).toBe(6 * 2);
    expect(result.usage.extraction.callsWithoutUsage).toBe(result.usage.extraction.calls);
    expect(Object.keys(result.entry.promptVersions)).toEqual(
      expect.arrayContaining([
        "short-answer",
        "extraction/classify",
        "questionWriting/generate",
        "questionWriting/review",
        "marking/free-text",
      ]),
    );
    expect(Object.keys(result.entry.promptVersions).some((k) => k.startsWith("judge"))).toBe(false);
    expect(formatEvalSummary(result)).toContain(
      "| Marking (rubric parts) | 4 / 6 | 66.7% | C118, TBD |",
    );
  });

  it("counts every failed call as a failed case, never a skipped one", async () => {
    const failing: LlmClient = {
      async complete() {
        throw new Error("provider unavailable");
      },
    };
    const { documents } = geometryCourse();
    const result = await runModelEval({
      provider: "openai",
      model: "down",
      llm: failing,
      fixtures: testFixtures(documents),
      fixturesSha256: "0".repeat(64),
      effort: "provider default",
    });
    expect(result.entry.passRates).toEqual({ extraction: 0, questionWriting: 0, marking: 0 });
    expect(result.tasks.extraction.cases[0]).toMatchObject({ error: "failed-call", total: 5 });
    expect(result.tasks.questionWriting.cases.every((c) => c.error === "failed-call")).toBe(true);
    expect(result.tasks.marking.total).toBe(6);
    expect(result.usage.total.failedCalls).toBe(result.usage.total.calls);
  });
});

describe("sensitivity report", () => {
  it("lists the passing models at each observed or given minimum, choosing none", async () => {
    const { documents, llm } = geometryCourse();
    const base = await runModelEval({
      provider: "anthropic",
      model: "a",
      llm: fakeProvider(llm),
      fixtures: testFixtures(documents),
      fixturesSha256: "0".repeat(64),
      effort: "provider default",
    });
    const other = {
      ...base,
      entry: {
        ...base.entry,
        id: "b",
        passRates: { extraction: 1, questionWriting: 1, marking: 1 },
      },
    };
    const observed = formatSensitivityReport([base, other]);
    expect(observed).toContain("C116, C117 and C118 stay TBD");
    expect(observed).toMatch(/\| 60\.0% \| anthropic\/a .*, anthropic\/b /);
    expect(observed).toMatch(/\| 100\.0% \| anthropic\/b \(/);
    const given = formatSensitivityReport([base, other], { marking: [0.9] });
    expect(given).toMatch(
      /## C118 \(marking\)\n\n\| Minimum[^\n]*\n[^\n]*\n\| 90\.0% \| anthropic\/b \(/,
    );
  });
});
