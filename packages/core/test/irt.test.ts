import { describe, expect, it } from "vitest";
import {
  chanceCorrect,
  expectedChanceCorrect,
  guessingFloor,
  loadTunables,
  startingAbility,
  updateAbility,
  updateAbilityWith,
} from "../src/index.js";
import type { Question, QuestionParams } from "../src/index.js";

const freeText = (difficulty: number): QuestionParams => ({
  difficulty,
  discrimination: 1,
  guessing: 0,
});

// Reference posteriors from brute-force integration over 200,001 points
// (mean ± 10 sd), independent of the grid used in core.
const REFERENCE: [number, number, QuestionParams, number, number, number][] = [
  [0, 1.5, freeText(0), 1, 0.7952747555493619, 1.2718246982921653],
  [0, 1.5, freeText(0), 0, -0.7952747555494929, 1.271824698292078],
  [
    0.5,
    0.4,
    { difficulty: 1.2, discrimination: 1, guessing: 0.25 },
    1,
    0.5515339753672235,
    0.39981980935045225,
  ],
  [-1, 1.5, freeText(1), 0.6, -0.27034004514372134, 1.2942463659937242],
];

describe("IRT ability update (ADR-0070)", () => {
  it("matches brute-force Bayes", () => {
    for (const [mean, uncertainty, q, score, postMean, postSd] of REFERENCE) {
      const post = updateAbilityWith({ mean, uncertainty }, q, score);
      expect(post.mean).toBeCloseTo(postMean, 6);
      expect(post.uncertainty).toBeCloseTo(postSd, 6);
    }
  });

  it("moves an uncertain estimate more than a confident one", () => {
    const wide = updateAbilityWith({ mean: 0, uncertainty: 1.5 }, freeText(0), 1);
    const narrow = updateAbilityWith({ mean: 0, uncertainty: 0.3 }, freeText(0), 1);
    expect(wide.mean).toBeGreaterThan(narrow.mean);
    expect(narrow.mean).toBeGreaterThan(0);
  });

  it("moves less after a correct multiple-choice answer than a correct free-text one", () => {
    const prior = { mean: 0, uncertainty: 1.5 };
    const mcq = updateAbilityWith(prior, { ...freeText(0), guessing: 0.25 }, 1);
    const free = updateAbilityWith(prior, freeText(0), 1);
    expect(mcq.mean).toBeLessThan(free.mean);
  });

  it("leaves a fully known ability alone", () => {
    expect(updateAbilityWith({ mean: 1, uncertainty: 0 }, freeText(0), 0)).toEqual({
      mean: 1,
      uncertainty: 0,
    });
  });

  it("stays finite after a long run of answers", () => {
    let ability = { mean: 0, uncertainty: 1.5 };
    for (let i = 0; i < 500; i++) ability = updateAbilityWith(ability, freeText(-3), 1);
    expect(Number.isFinite(ability.mean)).toBe(true);
    expect(ability.uncertainty).toBeGreaterThan(0);
  });

  it("rejects scores outside 0 to 1", () => {
    expect(() => updateAbilityWith({ mean: 0, uncertainty: 1 }, freeText(0), 1.2)).toThrow(
      RangeError,
    );
  });
});

describe("IRT chances", () => {
  it("uses the guessing floor", () => {
    expect(chanceCorrect(-50, { difficulty: 0, discrimination: 1, guessing: 0.25 })).toBeCloseTo(
      0.25,
      9,
    );
    expect(chanceCorrect(0, freeText(0))).toBeCloseTo(0.5, 12);
  });

  it("averages over uncertainty, pulling extreme chances towards the middle", () => {
    const sure = expectedChanceCorrect({ mean: 2, uncertainty: 0 }, freeText(0));
    const unsure = expectedChanceCorrect({ mean: 2, uncertainty: 1.5 }, freeText(0));
    expect(unsure).toBeLessThan(sure);
    expect(unsure).toBeGreaterThan(0.5);
  });

  it("takes the guessing floor from the format (A1)", () => {
    expect(guessingFloor({ format: "multiple-choice", options: ["a", "b", "c", "d"] })).toBe(0.25);
    expect(guessingFloor({ format: "free-text" })).toBe(0);
  });
});

describe("updateAbility with a stored question", () => {
  const question: Question = {
    id: "q1",
    format: "free-text",
    prompt: "What is the SI unit of resistance?",
    itemIds: ["1.1.2"],
    rubric: [{ itemId: "1.1.2", marks: 1, criteria: "ohm" }],
    difficulty: 0,
    createdAt: "2026-12-15T00:00:00.000Z",
  };

  it("starts from 0 with the B1 uncertainty and uses C13", async () => {
    const tunables = await loadTunables();
    const start = startingAbility(tunables);
    expect(start).toEqual({ mean: 0, uncertainty: 1.5 });
    const post = updateAbility(start, question, 1, tunables);
    expect(post.mean).toBeCloseTo(0.7952747555493619, 6);
  });

  it("refuses a question with no difficulty estimate", async () => {
    const tunables = await loadTunables();
    expect(() =>
      updateAbility(startingAbility(tunables), { ...question, difficulty: null }, 1, tunables),
    ).toThrow(/no difficulty/);
  });
});
