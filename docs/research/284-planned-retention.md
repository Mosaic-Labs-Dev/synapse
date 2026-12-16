# What should projection v1 assume about future reviews?

[Research #284](https://github.com/Mosaic-Labs-Dev/vanilla/issues/284) · [Proposed ADR-0072](../decisions/0072-selector-v1-working-choices.md) · [C37](../parameters.md#c37) · [Decision review #391](https://github.com/Mosaic-Labs-Dev/vanilla/issues/391)

**Use one FSRS stability interval as the v1 reference for testing before a planner exists.** That reproduces the current 0.9 input. Confidence is high in this conversion and low in the choice as a forecast. No tested setting consistently beat v0. Leave the release choice open.

## What the number controls

[FSRS](../../packages/core/src/model/fsrs.ts) defines stability S in days by R(S) = 0.9. Asking for an interval at 0.9 therefore returns S before rounding and bounds. The threshold only sets `due`. Given the same grade, prior state and review time, stability and difficulty are unchanged.

- [The selector](../../packages/core/src/selector/score.ts) uses `plannedRetention` for a fresh memory, for Good and Again if asked now, and after each hypothetical future Good. Under v0, exam recall ignores due dates. Under v1, an existing memory starts with **its saved due date**, no earlier than tomorrow. Only reviews strictly before the exam count. V1 assumes each future review succeeds and checks neither the time it would take nor competing reviews.
- [The simulator](../../packages/sim/src/simulate.ts) saves belief dates at a separate 0.9 after real simulated answers. The [hidden FSRS learner](../../packages/sim/src/students.ts) also uses 0.9 for dates. Both stay fixed. This isolates the option as implemented. At the other settings, the first saved date on the unasked path can therefore follow a different rule from the first date on the asked path. This is a limitation of interpreting the sweep as a complete calendar.
- [The FSRS due-only policy](../../packages/sim/src/policies.ts) compares current recall with 0.9 to choose a real action in that baseline. Only `full-v1` receives the experimental override. The script checks the threshold and equality of **every control result** across settings, excluding the sweep label.

## Paired sensitivity study

Run from the repository root with Node 24 and the workspace dependencies installed. The [script and simulator at ff06e62](https://github.com/Mosaic-Labs-Dev/vanilla/blob/ff06e628f9e331ae1cadd4a4213471775ed68fcd/packages/sim/test/planned-retention.ts) include the entire synthetic fixture. No learner records, private courses or model calls are needed.

```sh
node --conditions=development --import tsx packages/sim/test/planned-retention.ts
```

**Design.** Repeat the three-item prerequisite pattern from the [simulator tests](../../packages/sim/test/sim.test.ts) across four topics. Two fictional papers each give every topic an equal share. They swap which topics assess the two foundations together or their application. This deliberately tests mismatched mark weights. The [experiment](../../packages/sim/src/experiment.ts) alternates held-out papers by student and estimates weights from the other paper plus one uniform prior paper ([B11](../parameters.md#b11)). The study uses seed 1, the `evidence` world, fixed breaks and 16 simulated students per cell. Students ignore stop suggestions and try to end on a win, following [run 002](../evidence/simulator-run-002.md) and [CLI settings](../../packages/sim/src/cli.ts). The fixture size and paper split are test design choices, **unverified** as a realistic course.

**Probes.** Use the [B6](../parameters.md#b6) curve from the shipped tunables. Compute R(1, t) at t = 2, 1 and ½ days, matching the clock ratios already used for fast, matched and slow forgetting in [C41](../parameters.md#c41). Applied to stability S, these inputs request intervals of 2S, S and S/2 before rounding. Each setting runs against **all six** models at all three [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) horizons. Five policies per setting give 4,320 runs, including repeated controls. Reusing students and controls adds no independent evidence.

**Outcome.** Expected marks out of 100 on the held-out paper. The first two numeric score columns give fixed means. Each v1 column gives the mean paired change **from v0** and the [reporter's](../../packages/sim/src/report.ts) approximate 95% interval (mean ± 1.96 × sample SD of differences / √16). Students and exam papers match within each pair. Inputs in headings are rounded for display.

| Model | Days | v0 | FSRS due | v1 at 0.8459 | v1 at 0.9000 | v1 at 0.9403 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| matched | 3 | 40.79 | 37.50 | +1.35 [-1.42, +4.11] | -0.39 [-3.16, +2.39] | -3.94 [-7.72, -0.17] |
| fast-forgetter | 3 | 48.14 | 45.98 | +7.89 [+0.61, +15.17] | +5.48 [-2.04, +13.00] | -5.61 [-14.82, +3.59] |
| slow-forgetter | 3 | 42.01 | 38.38 | +4.02 [+0.23, +7.82] | +1.91 [-2.37, +6.18] | -5.09 [-13.78, +3.59] |
| power-law-memory | 3 | 42.80 | 47.00 | +10.84 [+3.28, +18.41] | +11.08 [+4.57, +17.58] | +7.34 [+1.68, +13.01] |
| wrong-prerequisites | 3 | 39.77 | 40.81 | +8.81 [+0.91, +16.72] | +7.61 [+1.03, +14.20] | +3.53 [-1.18, +8.25] |
| different-learner | 3 | 35.44 | 49.58 | +6.07 [+1.64, +10.49] | +5.76 [+0.37, +11.15] | +3.96 [-2.72, +10.64] |
| matched | 21 | 47.06 | 41.91 | -2.17 [-8.94, +4.61] | -0.69 [-5.33, +3.94] | -0.80 [-7.06, +5.46] |
| fast-forgetter | 21 | 63.21 | 45.64 | -15.05 [-22.36, -7.74] | -8.13 [-14.54, -1.73] | -12.12 [-19.96, -4.28] |
| slow-forgetter | 21 | 50.33 | 38.68 | -6.22 [-11.81, -0.63] | -1.79 [-5.85, +2.28] | -1.62 [-5.59, +2.35] |
| power-law-memory | 21 | 63.88 | 56.92 | +6.04 [+1.63, +10.45] | +5.77 [+1.14, +10.41] | +5.85 [+1.47, +10.23] |
| wrong-prerequisites | 21 | 46.04 | 38.28 | -0.89 [-5.14, +3.36] | +0.11 [-5.24, +5.45] | +1.34 [-3.87, +6.55] |
| different-learner | 21 | 46.21 | 47.30 | -2.60 [-8.34, +3.14] | -1.45 [-7.39, +4.49] | -0.59 [-6.57, +5.38] |
| matched | 90 | 50.38 | 35.23 | -10.56 [-12.96, -8.15] | -9.16 [-12.09, -6.22] | -10.24 [-13.38, -7.09] |
| fast-forgetter | 90 | 63.04 | 42.07 | -14.07 [-18.61, -9.52] | -12.81 [-16.82, -8.80] | -11.48 [-15.83, -7.13] |
| slow-forgetter | 90 | 46.60 | 30.77 | -5.93 [-10.44, -1.41] | -2.87 [-6.56, +0.82] | -3.58 [-7.99, +0.84] |
| power-law-memory | 90 | 67.21 | 58.36 | +2.64 [-0.63, +5.92] | +3.80 [+0.23, +7.37] | +3.51 [+0.07, +6.95] |
| wrong-prerequisites | 90 | 49.46 | 36.10 | -8.11 [-12.44, -3.77] | -5.61 [-8.11, -3.11] | -9.01 [-12.63, -5.39] |
| different-learner | 90 | 45.44 | 43.82 | -5.60 [-9.98, -1.22] | -5.56 [-9.46, -1.67] | -7.44 [-11.86, -3.01] |

With three days to the exam, moving from S to S/2 changed the mean difference for fast forgetters from +5.48 to −5.61 marks. At 90 days v1 trails v0 for the matched model at all three settings, yet the power-law learner favours v1 in the same comparison on mean marks. The experiment does not identify the mechanism.

| v1 input | Intervals above / below zero versus v0 | Versus FSRS due | Versus random | Versus old greedy |
| --- | ---: | ---: | ---: | ---: |
| 0.8459 | 6 / 7 | 10 / 0 | 15 / 0 | 18 / 0 |
| 0.9000 | 5 / 5 | 13 / 0 | 15 / 0 | 18 / 0 |
| 0.9403 | 3 / 6 | 8 / 0 | 14 / 0 | 18 / 0 |

Remaining intervals out of 18 include zero. These small-sample intervals lack a multiple-comparison correction. Treat them as descriptive checks. They do not compare v1 settings directly. [#320](https://github.com/Mosaic-Labs-Dev/vanilla/issues/320) covers sample size and intervals for formal verdicts.

**Small-sample check.** The [paired design](https://github.com/Mosaic-Labs-Dev/vanilla/blob/301120f/docs/research/320-simulator-intervals.md) uses Student’s t for independent matched units. For the 16 pairs here, replace 1.96 by the 97.5th percentile with 15 degrees of freedom (about 2.131). At 0.9 against v0, three intervals are positive, five negative and ten include zero. Two of the earlier positive intervals now include zero. The conclusion is unchanged. This sensitivity check cannot establish that the units are independent or replace a design with complete paper rotations.

**Time and secondary measures.** Available minutes and exam dates match within each pair. A final task, break or extra question can overrun the day. Across all cells, mean minutes used by v1 minus v0 ranged from −3 to +675. Thus the comparison cannot establish an advantage at equal time spent. The script prints actual minutes, session wins, day +30 expected marks and counts reaching each CLI target with mean minutes among those who reached it. For the matched 21-day case, all 16 reached 20 expected marks under both v0 and v1 at 0.9.

| Matched, 21 days | Exam marks | Minutes used | Minutes to 20 | Sessions ending right | Marks at day +30 |
| --- | ---: | ---: | ---: | ---: | ---: |
| v0 | 47.06 | 990 | 204 | 92% | 33.56 |
| v1 at 0.9 | 46.36 | 1,069 | 115 | 88% | 29.76 |

**Contrary evidence.** The project's [run 002 main grid](../evidence/simulator-run-002/report-main.md#c37-version-1-beats-version-0-does-not-pass-better-in-12-of-18-cells-worse-in-0) reported 12 positive intervals and no negative ones for v1 against v0. For matched learners at 90 days it reported +12.13. Here the current setting gives −9.16. Different course structure, limited coverage by two synthetic papers and model assumptions could matter. Neither comparison isolates these causes. The archived run tested one setting on [a 521-item electronics course](../evidence/simulator-run-001.md#setup). Its private inputs were unavailable for replication. Both are internal simulations, strong evidence of what the reports show, weak evidence for another course. Student behaviour, guessed time costs, shared assumptions about learning and the transfer from practice to exams remain **unverified**.

## What the sources support

Checked 2026-12-16, including the project code and reports above. Evidence ratings concern this forecast. The authors' public implementations establish what their algorithms do. Ages and competing interests beyond the affiliations noted are unverified.

- **Open Spaced Repetition, [py-fsrs v6.3.4, Scheduler](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L160-L181)** and [interval calculation](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L678-L695). Primary software source, strong for the default and conversion. It gives no rationale for choosing 0.9 for a dated exam. The project's [The Optimal Retention](https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Optimal-Retention) (edited 2024-12-12) describes minimising workload per unit of summed recall in Anki 24.04+, with ongoing new flashcards. Both are project documentation or code, without a comparative learner sample. No evidence for a fixed exam optimum.
- **Settles, B. & Meeder, B. (2016). [A Trainable Spaced Repetition Model for Language Learning](https://github.com/duolingo/halflife-regression/blob/0041df0dcd436bf1b4aa7a17a020d9c670db70d8/settles.acl16.pdf). Proceedings of ACL 54, 1848–1858, §4.1, Table 2.** Full peer-reviewed conference paper. Duolingo product research using two weeks of logs, 12.9 million student-word traces, first 90% for training. Half-life regression had lower mean absolute error than Leitner (0.128 versus 0.235) but slightly lower ranking AUC (0.538 versus 0.542). A better recall estimate need not improve ranking. Weak for exam scheduling given the different model, online vocabulary and outcome.
- **Tabibian, B., Upadhyay, U., De, A., Zarezade, A., Schölkopf, B. & Gomez-Rodriguez, M. (2019). [Enhancing human learning via spaced repetition optimization](https://doi.org/10.1073/pnas.1815156116). PNAS 116(10), 3988–3993.** Peer-reviewed article. Inspected the authors' [repository](https://github.com/Networks-Learning/memorize/tree/a5fe694c62da65b74160e37d1b0a1c6d90a4d7dd) and [sampler](https://github.com/Networks-Learning/memorize/blob/a5fe694c62da65b74160e37d1b0a1c6d90a4d7dd/memorize.py#L10-L27). The example uses 1,000 Duolingo learner-item pairs and samples times at a rate that rises with predicted forgetting. A finite sampling window alone gives no weighted exam objective. Weak for a fixed threshold.
- **Ye, J., Su, J. & Cao, Y. (2022). [A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling](https://doi.org/10.1145/3534678.3539081). KDD, 4381–4390.** Peer-reviewed conference paper. [MaiMemo's release](https://github.com/maimemo/SSP-MMC/tree/89a1423a8ac102cc85742f184177960c87837302) describes 220 million language-app logs, a product interest. Its [solver](https://github.com/maimemo/SSP-MMC/blob/89a1423a8ac102cc85742f184177960c87837302/algo/main.cpp#L45-L85) compares expected costs of recall and failure by difficulty and half-life. The [simulation](https://github.com/maimemo/SSP-MMC/blob/89a1423a8ac102cc85742f184177960c87837302/simulator.py#L20-L55) aims for a target half-life. Weak for an exam date, useful as an alternative to assuming guaranteed success.

For Tabibian and Ye only the primary public code and documentation were checked. Study effects and full sample details remain **unverified**. Other leads in [#284](https://github.com/Mosaic-Labs-Dev/vanilla/issues/284), including [Khajah et al.](https://doi.org/10.1111/tops.12077) on thresholds and [Cepeda et al.](https://doi.org/10.1111/j.1467-9280.2008.02209.x) on spacing, remain **unverified** here. No numeric recommendation rests on them.

## How to use the proposal

Keep `SelectorOptions.plannedRetention` as the explicit input. If approved for [#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61), read the v1 reference from a dedicated `C37` number in [tunables.yaml](../../packages/core/tunables.yaml), strictly between zero and one, and pass it only to projection. Today [selectNext](../../packages/core/src/selector/select.ts) is a stub and the proposed entry is absent. Do not silently fall back to B7 or copy the number into the simulator baseline.

This is a base policy for estimating what might happen after today's choice ([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)). It can change picks indirectly, but only the selector chooses a real action by expected marks per minute. Making the threshold a required due date would violate [B7](../parameters.md#b7). The separate B7 placeholder used by `reviewFsrs` is tracked in [#313](https://github.com/Mosaic-Labs-Dev/vanilla/issues/313). Undated courses still use [ADR-0046's rolling objective](../decisions/0046-no-exam-date-long-term-retention.md). No undated case was tested.

For [validation of this reference](https://github.com/Mosaic-Labs-Dev/vanilla/issues/427) alongside the [broader comparison](https://github.com/Mosaic-Labs-Dev/vanilla/issues/115), repeat across course maps, seeds and time budgets. Check realised minutes, align the first forecast date on both paths, and test missed and failed future reviews. Compare against v0 and fixed controls under every model before considering release. A future planner could replace the reference with feasible item dates on each path, evaluated against the learner's own observed review times and later unaided recall. [#114](https://github.com/Mosaic-Labs-Dev/vanilla/issues/114) promises no such per-item rule. The proposal requires no planner or new learner data.
