// From the root: node --conditions=development --import tsx packages/sim/src/deferral-report.ts
import { PRACTICE_FORMATS, loadTunables, settingsFromTunables } from "@synapse/core";
import { actions, cases, comparison, nextPicks, probes } from "./deferral.js";
import { ScaledFsrsMemory, PowerLawMemory } from "./students.js";

const settings = settingsFromTunables(await loadTunables());
console.log("Discount expectation = defer + w × slope, 0 < w < 1.");
console.table(
  PRACTICE_FORMATS.map((format) => {
    const rows = cases.filter((r) => r.format === format).map((r) => actions(r.event));
    return { format, n: rows.length, ...comparison(rows, (grade) => Number(grade !== "skip")) };
  }),
);

// Rates match makeStudent in students.ts (C41). The origin only shifts time.
const worlds = {
  matched: new ScaledFsrsMemory(settings.fsrs, 1, 0),
  fast: new ScaledFsrsMemory(settings.fsrs, 2, 0),
  slow: new ScaledFsrsMemory(settings.fsrs, 0.5, 0),
  power: new PowerLawMemory(),
};
const forecasts = [];
const assisted = [];
// Same-day gap from core/test/fsrs.test.ts, delayed probe from #166.
for (const days of [0.01, 7]) {
  for (const [model, memory] of Object.entries(worlds)) {
    for (const effect of ["again", "skip", "good"] as const) {
      const rows = probes(settings, memory, effect, days);
      if (model === "matched") {
        // Failure is graded and success is withheld in this subset (ADR-0077).
        const subset = rows.filter(
          (r) => r.event === "failure despite help" || r.event === "assisted success only",
        );
        // Compare with grading those same successes Good, holding all failures fixed.
        const good = rows.find((r) => r.event === "unaided recall")!.defer.p;
        const both = subset.map((r) =>
          r.event === "assisted success only" ? good - r.q : r.defer.bias,
        );
        assisted.push({
          days,
          effect,
          n: subset.length,
          failureOnly: comparison(subset, (r) => r.bias).defer,
          both: both.reduce((sum, bias) => sum + bias, 0) / both.length,
        });
      }
      const bias = comparison(rows, (r) => r.bias);
      const loss = comparison(rows, (r) => r.brier);
      const q = rows.reduce((sum, r) => sum + r.q, 0) / rows.length;
      forecasts.push({
        days,
        model,
        effect,
        n: rows.length,
        q,
        ...bias,
        lossDefer: loss.defer,
        lossAgain: loss.again,
      });
    }
  }
}
console.log("Signed bias and expected Brier loss over all cases");
console.table(forecasts);
console.log("Signed bias on failures despite help and assisted successes only (matched)");
console.table(assisted);

for (const projection of ["v0", "v1"] as const) {
  const picks = nextPicks(settings, projection);
  const rows = picks.flatMap((pick) =>
    cases.map(({ event }) => {
      const { defer, again } = actions(event);
      return { defer: pick[defer], again: pick[again] };
    }),
  );
  console.log(projection, "all cases", rows.length, {
    repeats: comparison(rows, (r) => r.repeat),
    minutes: comparison(rows, (r) => r.minutes),
  });
  console.log(projection, "flagged wrong guesses, one per distinct context", picks.length, {
    both: picks.filter((p) => p.skip.repeat && p.again.repeat).length,
    deferOnly: picks.filter((p) => p.skip.repeat && !p.again.repeat).length,
    againOnly: picks.filter((p) => !p.skip.repeat && p.again.repeat).length,
    neither: picks.filter((p) => !p.skip.repeat && !p.again.repeat).length,
    switchesByAge: [0, 3, 10].map(
      (age) => picks.filter((p) => p.age === age && p.skip.repeat !== p.again.repeat).length,
    ),
    first: picks[0],
  });
}
