import { describe, expect, it } from "vitest";
import {
  checkIsomorph,
  FakeLlm,
  generateIsomorph,
  isomorphSource,
  LlmOutputError,
  mayShowOriginal,
  prepareIsomorph,
  type IsomorphDraft,
} from "../src/index.js";

// A synthetic part, not from a real paper.
const source = {
  fullText: "A 4 ohm resistor carries a current of 2 A. Find the voltage across it and the power.",
  marks: 3,
};
const ohm = { id: "ohm", label: "Ohm's law" };
const power = { id: "power", label: "Electrical power" };
const draft = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt:
    "A heater element of 10 ohm draws 5 A. What potential difference is across it, and what power does it use?",
  itemIds: ["ohm", "power"],
  rubric: [
    { itemId: "ohm", marks: 1, criteria: "V = IR = 50 V." },
    { itemId: "power", marks: 2, criteria: "P = IV = 250 W." },
  ],
} satisfies IsomorphDraft;

describe("generateIsomorph (#100)", () => {
  it("sends the part's wording, printed marks and items, and returns a free-text spec", async () => {
    const llm = new FakeLlm([JSON.stringify(draft)]);
    await expect(generateIsomorph(llm, source, [ohm, power])).resolves.toStrictEqual(draft);
    expect(JSON.parse(llm.requests[0]!.messages[0]!.content)).toStrictEqual({
      part: source.fullText,
      printedMarks: 3,
      items: [ohm, power],
    });
    expect(prepareIsomorph(source, [ohm]).prompts).toEqual([{ name: "isomorph", version: 1 }]);
  });

  it("asks for a correction when the marks don't add up to the printed marks", async () => {
    const wrongTotal = {
      ...draft,
      rubric: [{ ...draft.rubric[0], marks: 1 }, draft.rubric[1]].map((p) => ({ ...p, marks: 1 })),
    };
    const llm = new FakeLlm([JSON.stringify(wrongTotal), JSON.stringify(draft)]);
    await expect(generateIsomorph(llm, source, [ohm, power])).resolves.toStrictEqual(draft);
    expect(llm.requests).toHaveLength(2);
    const failing = new FakeLlm([JSON.stringify(wrongTotal), JSON.stringify(wrongTotal)]);
    await expect(generateIsomorph(failing, source, [ohm, power])).rejects.toThrow(LlmOutputError);
  });

  it("accepts any positive total when no marks are printed, but keeps exactly the primary items", async () => {
    const unprinted = { ...source, marks: null };
    const llm = new FakeLlm([JSON.stringify(draft)]);
    await expect(generateIsomorph(llm, unprinted, [ohm, power])).resolves.toStrictEqual(draft);
    const missing = new FakeLlm([JSON.stringify(draft), JSON.stringify(draft)]);
    await expect(generateIsomorph(missing, unprinted, [ohm])).rejects.toThrow(LlmOutputError);
  });

  it("rejects a part without wording or with non-positive printed marks", () => {
    expect(() => prepareIsomorph({ fullText: " ", marks: 1 }, [ohm])).toThrow(/wording/);
    expect(() => prepareIsomorph({ ...source, marks: 0 }, [ohm])).toThrow(/printed marks/);
  });
});

describe("checkIsomorph (ADR-0044)", () => {
  const pass = async () => true;
  const fail = async () => false;

  it("withholds every draft while the tag, wording and difficulty checks are unavailable", async () => {
    await expect(checkIsomorph(draft, source, {})).resolves.toEqual({
      status: "withheld",
      reasons: [
        "tag check unavailable",
        "wording check unavailable",
        "difficulty check unavailable",
      ],
    });
  });

  it("withholds on a failed check and is ready only when all three pass", async () => {
    await expect(
      checkIsomorph(draft, source, { tags: pass, wording: fail, difficulty: pass }),
    ).resolves.toEqual({
      status: "withheld",
      reasons: ["wording overlaps the original"],
    });
    await expect(
      checkIsomorph(draft, source, { tags: pass, wording: pass, difficulty: fail }),
    ).resolves.toEqual({
      status: "withheld",
      reasons: ["difficulty differs from the original"],
    });
    await expect(
      checkIsomorph(draft, source, { tags: fail, wording: pass, difficulty: pass }),
    ).resolves.toEqual({
      status: "withheld",
      reasons: ["tags differ from the original"],
    });
    await expect(
      checkIsomorph(draft, source, { tags: pass, wording: pass, difficulty: pass }),
    ).resolves.toEqual({
      status: "ready",
      draft,
    });
  });
});

describe("stored parts", () => {
  const part = { id: "Q1(a)", question: "Q1", label: "a", text: "ask", share: 1, marks: 3 };

  it("shows originals only from papers allowed for direct practice", () => {
    expect(mayShowOriginal({ reservation: "practice" })).toBe(true);
    expect(mayShowOriginal({ reservation: "timed" })).toBe(false);
    expect(mayShowOriginal({ reservation: null })).toBe(false);
  });

  it("drafts only from a part whose own wording was kept", () => {
    expect(isomorphSource({ ...part, fullText: null })).toBeNull();
    expect(isomorphSource({ ...part, fullText: "wording" })).toEqual({
      fullText: "wording",
      marks: 3,
    });
  });
});
