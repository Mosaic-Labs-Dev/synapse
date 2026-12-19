// node --conditions=development --import tsx packages/sim/src/partial-recall-report.ts
import { Fsrs, loadTunables } from "@vanilla/core";
import { comparePartialRecall } from "./partial-recall.js";

for (const row of comparePartialRecall(Fsrs.fromTunables(await loadTunables()))) {
  console.log(JSON.stringify(row));
}
