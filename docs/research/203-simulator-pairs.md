# Which simulated results can be paired?

[Issue #203](https://github.com/Mosaic-Labs-Dev/vanilla/issues/203) concerns the evidence used to compare selector rules under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). It affects reports that combine conditions with the same student model and exam horizon.

## Evidence

**Reporter and experiment code.** Mosaic Labs, Synapse simulator, [report.ts](https://github.com/Mosaic-Labs-Dev/vanilla/blob/816acca/packages/sim/src/report.ts#L43-L77) and [experiment.ts](https://github.com/Mosaic-Labs-Dev/vanilla/blob/816acca/packages/sim/src/experiment.ts#L48-L113), commit `816acca`, inspected 2026-12-16. The experiment reuses a student number across policies and sweeps. The reporter indexed marks by model, days, policy and student. A later sweep overwrote earlier marks. It also paired different held-out papers if the student numbers matched.

Reproduction with eight synthetic rows, two students with one paper each, the matched model, 21 days, fixed breaks and the stop rule off:

| Sweep | Random marks per student | Full v1 marks per student | Paired difference |
| --- | --- | --- | --- |
| First | 10 | 12 | +2 |
| Second | 10 | 8 | −2 |

The old reporter returned only −2 in this order and only +2 in reverse. Each sweep has two pairs. The regression test uses invented marks to check the arithmetic and makes no estimate of a learning effect. **Strong evidence** for the defect from a deterministic reproduction on the implementation itself.

**Archived report.** Mosaic Labs, [Simulator run 002, sweep results](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/docs/evidence/simulator-run-002/report-sweeps.md), 2026-12-15, inspected 2026-12-16. This internal simulation reports 560 runs. Its per-policy table lists seven settings with 16 simulated students each for full v1 and FSRS due-only. Its paired verdict lists one cell of 16. **Strong evidence** for the mismatch in counts. These sources belong to the same project and have no independent replication here. They provide **no evidence** of the missing paired intervals or effects on real learners.

## Recovery

Keep the historical reports intact. Use the original private JSONL rows to regenerate the affected comparisons locally with the corrected reporter. Confirm the same course, seed, tunables and simulator configuration across policies and give different overrides distinct sweep names. The rows omit seeds and raw override values. If provenance is unclear or the rows are unavailable, rerun the experiment with those settings recorded. Never commit the course files or raw rows.

Per-policy means are separate summaries. Rounded means alone cannot reconstruct the variation in within-student differences needed for the paired intervals. Treat archived combined sweep verdicts as unresolved until regenerated. A single-condition comparison with unique matching student and paper pairs does not have this overwrite problem.
