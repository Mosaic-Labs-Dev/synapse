// Pilot, not parameter fitting. Grid definitions and limitations in
// docs/research/306-ability-sharing.md and the variance budget from #350.
import { loadTunables, settingsFromTunables, startingAbility } from "@synapse/core";
import { mean } from "./initial-uncertainty.js";
import {
  arms,
  calibration,
  draw,
  forecast,
  layout,
  pairedRates,
  practice,
  rotations,
  routes,
  type World,
} from "./sharing.js";

const t = await loadTunables();
const settings = settingsFromTunables(t);
const prior = startingAbility(t);
const current = { mean: -1, student: 0.5, topic: 0.5, item: 0.8, rho: 0 };
const within = Math.hypot(current.topic, current.item);
const full = Math.hypot(current.student, within);
const worlds: Record<string, World> = {
  independent: { ...current, student: 0, topic: 0, item: full },
  centred: { ...current, mean: prior.mean, student: 0, topic: 0, item: full },
  student: { ...current, student: full, topic: 0, item: 0, rho: 0 },
  topic: { ...current, student: 0, topic: full, item: 0, rho: 0 },
  reference: current,
  edges: { ...current, topic: 0, item: within, rho: 0.5 },
  both: { ...current, rho: 0.5 },
  centredBoth: { ...current, mean: prior.mean, rho: 0.5 },
  perfect: { ...current, rho: 1 },
};
for (const [world, sd] of Object.entries(worlds)) {
  for (const cross of ["neither", "first", "both"] as const) {
    for (const swap of ["none", "first", "both"] as const) {
      const graph = layout(cross, swap);
      const students = Array.from({ length: rotations * 2 }, (_, i) =>
        draw(graph, sd, i, settings.discrimination),
      );
      for (const strength of [0.5, 1]) {
        let baseline: number[] = [];
        let control: number[] = [];
        for (const arm of arms) {
          const weights = routes(graph, arm);
          const predictions = students.flatMap((s) => forecast(s, prior, weights, strength));
          const adaptive = students.map((s, i) =>
            practice(s, prior, weights, strength, settings, i % 2 === 0 ? 0 : 1),
          );
          const rates = adaptive.map((r) => r.rate);
          const gains = adaptive.map((r) => r.averageGainRate);
          if (arm === "-") {
            baseline = rates;
            control = gains;
          }
          const paired = pairedRates(rates.map((x, i) => x - baseline[i]!));
          console.log(
            JSON.stringify({
              world,
              sd,
              cross,
              swap,
              strength,
              arm,
              loss: mean(predictions.map((p) => p.loss)),
              ece: calibration(predictions),
              untestedSD: Math.min(...predictions.map((p) => p.sd)),
              minutes: adaptive[0]!.minutes,
              rate: mean(rates),
              ...paired,
              bothPapers: pairedRates(gains.map((x, i) => x - control[i]!)),
            }),
          );
        }
      }
    }
  }
}
