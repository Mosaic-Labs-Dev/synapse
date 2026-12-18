// Reproduce #286. The grids and sample size are research inputs only.
// See docs/research/286-initial-uncertainty.md for the design and limitations.
import {
  loadTunables,
  settingsFromTunables,
  startingAbility,
  updateAbilityWith,
} from "@vanilla/core";
import { history, mean, refitLosses, replay } from "./initial-uncertainty.js";
import { mixSeed } from "./random.js";
import { EVIDENCE } from "./students.js";

const tunables = await loadTunables();
const settings = settingsFromTunables(tunables);
const prior = startingAbility(tunables);
const { low, high } = tunables.get<{ low: number; high: number }>("C6");
const q = { difficulty: 0, discrimination: settings.discrimination, guessing: 0 };
const post = updateAbilityWith(prior, q, 1);
// Contraction from one centred question on each of 'low' distinct items.
const target = 1 - (low / high) * (1 - (post.uncertainty / prior.uncertainty) ** 2);
const widths = [0.5, 1, 1.5, 2, 2.5, 3];
const baseline = widths.indexOf(prior.uncertainty);
if (baseline < 0) throw new Error("Include the shipped B1 in the grid");

const worlds = [0, -1, -2].flatMap((mean) =>
  [0.5, 1, 2].map((spread) => ({ mean, spread, noise: 0 })),
);
worlds.push({ mean: -1, spread: 1, noise: EVIDENCE.difficultyNoise });

function paired(differences: number[]) {
  const delta = mean(differences);
  const se = Math.sqrt(mean(differences.map((x) => (x - delta) ** 2)) / (differences.length - 1));
  return { delta, se };
}

console.log(JSON.stringify({ target, discrimination: settings.discrimination }));
for (const world of worlds) {
  const students = Array.from({ length: 2000 }, (_, i) => {
    const record = history(mixSeed(286, i), world, high, 4, settings.discrimination);
    return widths.map((width) => replay(record, settings, width, low, target));
  });
  const rows = widths.map((width, k) => {
    const runs = students.map((s) => s[k]!);
    const early = runs.map((r) => mean(r.losses.slice(0, 2 * high)));
    const full = runs.map((r) => mean(r.losses));
    const refits = [24, 36, 48].map((after) => {
      const losses = students.map((student) => {
        const grid = student.map((r) => r.losses);
        return mean(refitLosses(grid[k]!, grid, after));
      });
      return { after, loss: mean(losses), ...paired(losses.map((x, i) => x - full[i]!)) };
    });
    return {
      width,
      early: mean(early),
      ...paired(students.map((s, i) => early[i]! - mean(s[baseline]!.losses.slice(0, 2 * high)))),
      cappedLength: mean(runs.map((r) => Math.max(low, r.length ?? high))),
      censored: mean(runs.map((r) => Number(r.length === null))),
      changeThompson: mean(students.map((s) => Number(s[k]!.thompson !== s[baseline]!.thompson))),
      changeGreedy: mean(students.map((s) => Number(s[k]!.greedy !== s[baseline]!.greedy))),
      untested: mean(runs.map((r) => Number(r.untested))),
      full: mean(full),
      refits,
    };
  });
  console.log(JSON.stringify({ world, rows }));
}
