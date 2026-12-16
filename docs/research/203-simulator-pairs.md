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

## Archived sweeps

The [follow-up audit](https://github.com/Mosaic-Labs-Dev/vanilla/issues/239) found the same discrepancy in both reports. Mosaic Labs published these internal Synapse simulations on 2026-12-15. We checked the archived tables on 2026-12-16.

| Sweep report | Runs | Policies | Settings per policy | Simulated students per setting and policy | Cells shown per paired verdict |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Run 001](../evidence/simulator-run-001/report-sweeps.md) | 864 | 6 | 9 | 16 | 1 |
| [Run 002](../evidence/simulator-run-002/report-sweeps.md) | 560 | 5 | 7 | 16 | 1 |

To check the counts, group the rows under “Every rule, per cell” by policy and count the distinct sweep names. In both reports, for example, full v1 and FSRS due-only cover the same set of settings within each run. Each verdict shows just one interval with 16 pairs and no sweep name. A passing heading cannot establish that the rule won across those settings.

**Which setting might have survived?** Assuming the same students contributed to both means, the paired mean difference equals the difference of the means. For each setting, subtract each comparator's mean from the full v1 mean and compare with the reported differences. All three numbers are rounded to two decimals, so rounding can account for up to 0.015 marks (3 × 0.005).

Only `lesson gain 1.5` in run 001 matches all five differences within rounding. Only `fatigue as run 001` in run 002 matches all four. For example, the latter gives 18.17 − 2.58 = 15.59 against FSRS due-only, compared with the reported 15.58. These are plausible matches. The tables alone cannot confirm which rows survived the overwrite or how they were ordered.

**Strong evidence** for the count mismatch from the reports themselves. These sources belong to the same project and have no independent replication here. They provide **no evidence** of the missing paired intervals or effects on real learners.

## Recovery

Keep the historical reports intact. Use the original private JSONL rows to regenerate the affected comparisons locally with the corrected reporter. Confirm the same course, seed, tunables and simulator configuration across policies and give different overrides distinct sweep names. The rows omit seeds and raw override values. If provenance is unclear or the rows are unavailable, rerun the experiment with those settings recorded. Never commit the course files or raw rows.

Per-policy means are separate summaries. Rounded means alone cannot reconstruct the variation in within-student differences needed for the paired intervals. Treat archived combined sweep verdicts as unresolved until regenerated. A single-condition comparison with unique matching student and paper pairs does not have this overwrite problem.
