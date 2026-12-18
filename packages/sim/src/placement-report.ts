// Usage and scenario sources in docs/research/307-placement.md.
import {
  loadTunables,
  settingsFromTunables,
  startingAbility,
  updateAbilityWith,
} from "@vanilla/core";
import { placementWorld } from "./placement-world.js";
import { reductionRate, trial } from "./placement-study.js";
import { mixSeed } from "./random.js";

const t = await loadTunables();
const settings = settingsFromTunables(t);
const { low, high } = t.get<{ low: number; high: number }>("C6");
const baseline = startingAbility(t);
const q = { difficulty: 0, discrimination: settings.discrimination, guessing: 0 };
const floor = reductionRate(updateAbilityWith(baseline, q, 1), q, settings.questionMinutes.worded);
// Repeat the original run 002 cohort size for this small paired pilot.
for (let learner = 0; learner < 16; learner++) {
  const seed = mixSeed(307, learner);
  for (const model of ["matched", "wrong-prerequisites"] as const) {
    const world = placementWorld(t, seed, model, 2 * high);
    for (const width of [1, baseline.uncertainty, 2]) {
      for (const share of [false, true]) {
        for (const feedback of [false, true]) {
          const inputs = { seed, width, share, feedback, slots: 2 * high };
          function evaluate(connected: boolean, cap: number, rate?: number) {
            const { path, ...results } = trial(world, settings, {
              ...inputs,
              cap,
              connected,
              floor: rate,
            });
            console.log(
              JSON.stringify({
                learner,
                model,
                ...inputs,
                connected,
                cap,
                floor: rate ?? null,
                first: path[0],
                ...results,
              }),
            );
          }
          evaluate(false, 0);
          for (const connected of [false, true]) {
            evaluate(connected, low);
            evaluate(connected, high);
            evaluate(connected, high, floor);
          }
        }
      }
    }
  }
}
