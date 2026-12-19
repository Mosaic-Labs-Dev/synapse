// Past papers in question generation: isomorphs (#100) and style examples
// (#158), with the reserved-paper rules of ADR-0044.
import { describe, expect, it } from "vitest";
import {
  checkWordingOverlap,
  generateWithPastPapers,
  isomorphCandidates,
  loadTunables,
  planPastPaperQuestion,
  sourceCoverage,
  wordingTokens,
  type IsomorphDraft,
  type IsomorphHooks,
  type PastPaperSnapshot,
  type PastPaperSteps,
  type StoredPaper,
  type Tunables,
} from "../src/index.js";

// Synthetic papers and parts, not from a real exam.
const part = (id: string, fullText: string | null, marks: number | null = 2) => ({
  id,
  question: id.slice(0, 2),
  label: id.slice(3, 4),
  text: "short ask",
  share: 1,
  marks,
  fullText,
});
const practicePaper: StoredPaper = {
  fileName: "2024.pdf",
  year: 2024,
  reservation: "practice",
  parts: [
    part("Q1(a)", "A cuboid is 6 cm by 4 cm by 3 cm. Calculate its volume."),
    part("Q1(b)", null),
    part("Q2(a)", "Find the area of a rectangle 5 cm by 2 cm.", 1),
  ],
};
const timedPaper: StoredPaper = {
  fileName: "2025.pdf",
  year: 2025,
  reservation: "timed",
  parts: [part("Q1(a)", "A crate is 2 m by 1 m by 1 m. Calculate its volume.")],
};
const unchosenPaper: StoredPaper = { ...timedPaper, fileName: "2023.pdf", reservation: null };

function snapshot(
  papers: StoredPaper[],
  guessed: Record<string, string[]> = {},
): PastPaperSnapshot {
  const tags: Record<string, string[]> = {
    "Q1(a)": ["volume"],
    "Q1(b)": ["volume"],
    "Q2(a)": ["area"],
  };
  return {
    papers,
    primary: new Map(
      papers.map((p) => [p.fileName, new Map(p.parts.map((x) => [x.id, tags[x.id] ?? []]))]),
    ),
    guessed: new Map(Object.entries(guessed).map(([file, ids]) => [file, new Set(ids)])),
  };
}

async function withValues(values: Record<string, number>): Promise<Tunables> {
  const defaults = await loadTunables();
  let overrides = {};
  for (const [id, value] of Object.entries(values)) {
    overrides = defaults.withOverride(overrides, id, "manual", value, "test value");
  }
  return defaults.forStudent(overrides);
}

const isomorph: IsomorphDraft = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "A shipping box measures 50 by 20 by 10 centimetres. How much space does it enclose?",
  itemIds: ["target"],
  rubric: [{ itemId: "target", marks: 2, criteria: "10000 cubic centimetres" }],
};
const pass = async () => true;
const hooks: Required<IsomorphHooks> = {
  tags: pass,
  difficulty: pass,
  estimateDifficulty: async () => 0.5,
};

type Result = { spec: IsomorphDraft; difficulty: number; from: string };
function steps(over: Partial<PastPaperSteps<Result>> = {}) {
  const calls: string[] = [];
  const base: PastPaperSteps<Result> = {
    async plain() {
      calls.push("plain");
      return { spec: { ...isomorph, prompt: "Plain question" }, difficulty: 0, from: "plain" };
    },
    async styled() {
      calls.push("styled");
      return {
        spec: { ...isomorph, prompt: "A fresh styled question" },
        difficulty: 0,
        from: "styled",
      };
    },
    async isomorph() {
      calls.push("isomorph");
      return isomorph;
    },
    fromIsomorph: (spec, difficulty) => ({ spec, difficulty, from: "isomorph" }),
    reread: () => snapshot([practicePaper, timedPaper]),
  };
  return { calls, steps: { ...base, ...over } };
}

describe("wording overlap (C31 measure)", () => {
  it("tokenises with NFKC, lower case and letter or number runs", () => {
    expect(wordingTokens("Ｆind the AREA, 6cm².")).toEqual(["find", "the", "area", "6cm2"]);
    expect(wordingTokens(" … ")).toEqual([]);
  });

  it("counts each source token once, with repeats, over the source length", () => {
    expect(sourceCoverage("the cat and the dog", "the dog")).toEqual({ matched: 2, total: 5 });
    expect(sourceCoverage("the the", "the the the")).toEqual({ matched: 2, total: 2 });
    expect(sourceCoverage("", "anything")).toBeNull();
    expect(sourceCoverage("anything", "")).toBeNull();
  });

  it("rejects a full copy whatever the bound, and padding cannot hide it", () => {
    const source = "Calculate its volume.";
    expect(checkWordingOverlap(source, "Try this. CALCULATE ITS VOLUME now", null)).toBe(
      "overlaps",
    );
    expect(checkWordingOverlap(source, "volume its calculate", 1)).toBe("overlaps");
  });

  it("is unavailable, never a pass, while the bound is unset or a text has no words", () => {
    expect(checkWordingOverlap("Calculate its volume.", "Find a new area.", null)).toBe(
      "unavailable",
    );
    expect(checkWordingOverlap("", "Find a new area.", 0.5)).toBe("unavailable");
  });

  it("passes only coverage strictly below the bound", () => {
    // Two of four source tokens are covered.
    const source = "find the cuboid volume";
    expect(checkWordingOverlap(source, "find the tank", 0.51)).toBe("distinct");
    expect(checkWordingOverlap(source, "find the tank", 0.5)).toBe("overlaps");
    expect(checkWordingOverlap(source, "find the tank", 0)).toBe("overlaps");
  });
});

describe("isomorphCandidates (ADR-0044)", () => {
  it("never uses parts of papers saved for timed conditions or not yet chosen", () => {
    expect(isomorphCandidates(snapshot([timedPaper, unchosenPaper]), ["volume"])).toEqual([]);
  });

  it("takes allowed parts with kept wording whose primary items match exactly", () => {
    const found = isomorphCandidates(snapshot([practicePaper, timedPaper]), ["volume"]);
    expect(found).toEqual([
      {
        paperId: "2024.pdf",
        partId: "Q1(a)",
        source: { fullText: practicePaper.parts[0]!.fullText, marks: 2 },
      },
    ]);
    expect(isomorphCandidates(snapshot([practicePaper]), ["volume", "area"])).toEqual([]);
  });

  it("leaves out a part whose primary item was only guessed", () => {
    expect(
      isomorphCandidates(snapshot([practicePaper], { "2024.pdf": ["Q1(a)"] }), ["volume"]),
    ).toEqual([]);
  });
});

describe("planPastPaperQuestion", () => {
  it("falls back to the plain generator while C31, C107 and C115 are TBD", async () => {
    const plan = planPastPaperQuestion(
      snapshot([practicePaper]),
      ["volume"],
      await loadTunables(),
      hooks,
    );
    expect(plan).toEqual({
      kind: "plain",
      skipped: [
        "isomorph: wording bound unset (C31)",
        "style examples: count unset (C107)",
        "style examples: wording bound unset (C115)",
      ],
    });
  });

  it("skips isomorphs until the tag, difficulty and estimate hooks are all given", async () => {
    const tunables = await withValues({ C31: 0.5 });
    const plan = planPastPaperQuestion(snapshot([practicePaper]), ["volume"], tunables, {
      tags: pass,
    });
    expect(plan.kind).toBe("plain");
    expect(plan.skipped).toEqual(
      expect.arrayContaining([
        "isomorph: difficulty check unavailable",
        "isomorph: difficulty estimate unavailable",
      ]),
    );
  });

  it("plans an isomorph when a source part and every check are available", async () => {
    const tunables = await withValues({ C31: 0.5 });
    const plan = planPastPaperQuestion(snapshot([practicePaper]), ["volume"], tunables, hooks);
    expect(plan.kind).toBe("isomorph");
    if (plan.kind === "isomorph") expect(plan.candidate.partId).toBe("Q1(a)");
  });

  it("never picks style examples from timed or unchosen papers", async () => {
    const tunables = await withValues({ C107: 3, C115: 0.5 });
    const plan = planPastPaperQuestion(snapshot([timedPaper, unchosenPaper]), ["volume"], tunables);
    expect(plan).toEqual({
      kind: "plain",
      skipped: ["isomorph: no source part", "style examples: none eligible"],
    });
    const mixed = planPastPaperQuestion(
      snapshot([timedPaper, practicePaper, unchosenPaper]),
      ["volume"],
      tunables,
    );
    expect(mixed.kind).toBe("style-examples");
    if (mixed.kind === "style-examples") {
      expect(mixed.examples.map((e) => e.paperId)).toEqual(["2024.pdf", "2024.pdf"]);
      expect(mixed.examples[0]!.partId).toBe("Q1(a)");
    }
  });

  it("uses no style examples when C107 is zero", async () => {
    const tunables = await withValues({ C107: 0, C115: 0.5 });
    expect(planPastPaperQuestion(snapshot([practicePaper]), ["area"], tunables).kind).toBe("plain");
  });
});

describe("generateWithPastPapers", () => {
  async function isomorphPlan(over: IsomorphHooks = {}) {
    const tunables = await withValues({ C31: 0.5 });
    return planPastPaperQuestion(snapshot([practicePaper]), ["volume"], tunables, {
      ...hooks,
      ...over,
    });
  }

  it("serves a checked isomorph with its own difficulty estimate", async () => {
    const { calls, steps: s } = steps();
    const out = await generateWithPastPapers(await isomorphPlan(), s);
    expect(out).toEqual({
      route: "isomorph",
      result: { spec: isomorph, difficulty: 0.5, from: "isomorph" },
    });
    expect(calls).toEqual(["isomorph"]);
  });

  it("falls back when the isomorph copies its source's wording", async () => {
    const copy = { ...isomorph, prompt: practicePaper.parts[0]!.fullText! };
    const { calls, steps: s } = steps({ isomorph: async () => copy });
    const out = await generateWithPastPapers(await isomorphPlan(), s);
    expect(out.route).toBe("plain");
    expect(out.fallback).toEqual(["isomorph: wording overlaps the original"]);
    expect(calls).toEqual(["plain"]);
  });

  it("falls back when the tag or difficulty check fails", async () => {
    const fail = async () => false;
    const tags = await generateWithPastPapers(await isomorphPlan({ tags: fail }), steps().steps);
    expect(tags.fallback).toEqual(["isomorph: tags differ from the original"]);
    const hard = await generateWithPastPapers(
      await isomorphPlan({ difficulty: fail }),
      steps().steps,
    );
    expect(hard.fallback).toEqual(["isomorph: difficulty differs from the original"]);
  });

  it("falls back when generation or the estimate fails", async () => {
    const broken = steps({
      isomorph: async () => {
        throw new Error("model down");
      },
    });
    const out = await generateWithPastPapers(await isomorphPlan(), broken.steps);
    expect(out.fallback).toEqual(["isomorph: generation failed"]);
    const noEstimate = await generateWithPastPapers(
      await isomorphPlan({
        estimateDifficulty: async () => {
          throw new Error("no estimate");
        },
      }),
      steps().steps,
    );
    expect(noEstimate.route).toBe("plain");
  });

  it("drops an isomorph whose paper was saved for timed conditions during generation", async () => {
    const now = { ...practicePaper, reservation: "timed" as const };
    const { steps: s } = steps({ reread: () => snapshot([now]) });
    const out = await generateWithPastPapers(await isomorphPlan(), s);
    expect(out.fallback).toEqual(["isomorph: paper no longer allowed"]);
    expect(out.result.from).toBe("plain");
  });

  async function stylePlan() {
    const tunables = await withValues({ C107: 1, C115: 0.5 });
    return planPastPaperQuestion(snapshot([practicePaper]), ["area"], tunables);
  }

  it("serves a styled question that shares little wording with its examples", async () => {
    const plan = await stylePlan();
    expect(plan.kind).toBe("style-examples");
    const { calls, steps: s } = steps();
    const out = await generateWithPastPapers(plan, s);
    expect(out.route).toBe("style-examples");
    expect(calls).toEqual(["styled"]);
  });

  it("falls back when a styled question copies an example", async () => {
    const plan = await stylePlan();
    const copy = "Find the area of a rectangle 5 cm by 2 cm, please.";
    const { calls, steps: s } = steps({
      styled: async () => ({ spec: { ...isomorph, prompt: copy }, difficulty: 0, from: "styled" }),
    });
    const out = await generateWithPastPapers(plan, s);
    expect(out.fallback).toEqual(["style examples: wording overlaps an example"]);
    expect(calls).toEqual(["plain"]);
  });

  it("falls back when a styled question has no words to compare", async () => {
    const plan = await stylePlan();
    const { steps: s } = steps({
      styled: async () => ({
        spec: { ...isomorph, prompt: "∑ ≥ ∫" },
        difficulty: 0,
        from: "styled",
      }),
    });
    const out = await generateWithPastPapers(plan, s);
    expect(out.fallback).toEqual(["style examples: wording check unavailable"]);
  });

  it("drops a styled question when its example's paper is no longer allowed", async () => {
    const plan = await stylePlan();
    const now = { ...practicePaper, reservation: null };
    const out = await generateWithPastPapers(plan, steps({ reread: () => snapshot([now]) }).steps);
    expect(out.fallback).toEqual(["style examples: paper no longer allowed"]);
  });

  it("lets errors from the plain generator propagate", async () => {
    const plan = planPastPaperQuestion(snapshot([]), ["area"], await loadTunables());
    const failing = steps({
      plain: async () => {
        throw new Error("model down");
      },
    });
    await expect(generateWithPastPapers(plan, failing.steps)).rejects.toThrow("model down");
  });
});
