// node --conditions=development --import tsx packages/sim/src/prerequisite-report.ts
import { loadTunables, settingsFromTunables, startingAbility } from "@synapse/core";
import { prerequisiteCell } from "./prerequisite-controls.js";

const tunables = await loadTunables();
const settings = settingsFromTunables(tunables);
const prior = startingAbility(tunables);
for (const truth of ["product", "ability", "shared"] as const) {
  for (const wrongLinks of [false, true]) {
    for (const days of [3, 21, 90] as const) {
      console.log(JSON.stringify(prerequisiteCell(settings, prior, { truth, wrongLinks, days })));
    }
  }
}
