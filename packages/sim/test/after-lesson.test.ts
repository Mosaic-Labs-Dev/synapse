import { describe, expect, it } from "vitest";
import {
  chanceCorrect,
  loadTunables,
  settingsFromTunables,
  updateAbilityWith,
} from "@synapse/core";
import { abilityAfterAnswer } from "../src/simulate.js";

describe("belief after the first answer after a lesson (#228)", () => {
  it("scores the answer against the taught ability and adds no step δ", async () => {
    const s = settingsFromTunables(await loadTunables());
    const before = { mean: 0, uncertainty: 1.5 };
    const params = { difficulty: 0, discrimination: s.discrimination, guessing: 0 };
    const chance = chanceCorrect(0, params);
    const gain = s.lessonGain * Math.exp(s.assistance.intercept - s.assistance.slope * chance);
    const pick = { questionFormat: "worded", lessonFormat: "text" } as const;
    for (const correct of [true, false]) {
      const expected = updateAbilityWith({ ...before, mean: gain }, params, correct ? 1 : 0);
      expect(abilityAfterAnswer(before, 0, pick, correct, false, s, false)).toEqual(expected);
    }
    // Scored at the taught ability, a right answer is less surprising than before the lesson.
    const old = updateAbilityWith(before, params, 1).mean + gain;
    expect(abilityAfterAnswer(before, 0, pick, true, false, s, false).mean).toBeLessThan(old);
  });

  it("keeps scoring a plain question first and adding δ after it", async () => {
    const s = settingsFromTunables(await loadTunables());
    const before = { mean: 0.3, uncertainty: 0.8 };
    const params = { difficulty: 0.5, discrimination: s.discrimination, guessing: 0 };
    const chance = chanceCorrect(0.3, params);
    const step = s.delta * (chance + (1 - chance) * s.wrongAnswerShare);
    const updated = updateAbilityWith(before, params, 0);
    const pick = { questionFormat: "worded" } as const;
    expect(abilityAfterAnswer(before, 0.5, pick, false, false, s, false)).toEqual({
      ...updated,
      mean: updated.mean + step,
    });
    expect(abilityAfterAnswer(before, 0.5, pick, false, true, s, false)).toEqual(updated);
  });
});
