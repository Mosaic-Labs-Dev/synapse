# How should we plan before we know the exam date?

**Keep 90 days as an unverified comparison when there is no date.** No rolling horizon won under every memory model. With a known period, test its actual bounds first. For a rough month and year, test the whole named month without adding days. Treat equal weights as a reproducible starting point. We have no independent measure of month-reporting errors or the distribution of exam dates.

[Study #460](https://github.com/Mosaic-Labs-Dev/vanilla/issues/460) · [Proposed ADR-0112](../decisions/0112-exam-windows.md) · [Human review #482](https://github.com/Mosaic-Labs-Dev/vanilla/issues/482)

## What the calendar tells us

Ramon Lawrence, University of British Columbia Okanagan, *COSC 404 Database System Implementation*, course syllabi and schedules. Read the public revision history on 16 December 2026.

| Term | Earlier published interval, inclusive | Later schedule | Position |
| --- | --- | --- | --- |
| 2022 | [14–29 April](https://github.com/rlawrenc/cosc_404/blob/e6bd03a4da93aa0a2a67541927218b366cf23c5a/README.md#L123-L124) with [date pending](https://github.com/rlawrenc/cosc_404/blob/e6bd03a4da93aa0a2a67541927218b366cf23c5a/README.md#L38) | [22 April](https://github.com/rlawrenc/cosc_404/blob/581ede4d484130519407d47fa135ef9f53f6a845/README.md#L38), [retained in May](https://github.com/rlawrenc/cosc_404/blob/1ded1c32e88504ca6e747c3c43604a12e0d0eace/README.md#L38) | 9 of 16 |
| 2023 | [17–28 April](https://github.com/rlawrenc/cosc_404/blob/62f89f554dd5928bc743f6f6df2946eef59fde5b/README.md#L125-L126) | [28 April](https://github.com/rlawrenc/cosc_404/blob/5e568ae19caebc6ebac91a73e6bd27133d19e11d/README.md#L105), [retained in May](https://github.com/rlawrenc/cosc_404/blob/0ca4063afd22247e9cd685d4e2c6608fcb1b9e87/README.md#L109) | 12 of 12 |

High confidence in the dated documents. Two offerings of one course can illustrate a boundary problem only. Neither verifies attendance or a personal timetable. April was already in the syllabi. The month-only scenario deliberately hides the bounds. It is **not** a student prediction. 22 April is one of the two central dates in 2022. In 2023 even the later central date, 23 April, is five days early.

## Paired experiment

Run from the repository root on Node 24.

```sh
node --conditions=development --import tsx packages/sim/src/exam-window-study.ts
```

The [experiment](../../packages/sim/src/exam-windows.ts) emits 32 summaries. It uses the [run 002](../evidence/simulator-run-002.md) cell size of 16 synthetic learners. Seed by issue number and learner index. Share difficulties and item-by-review draws between policies. Reuse each rolling history for both periods. These are repeated observations of the same learners.

- **Time.** Start on 9 January 2023, day zero of the earlier syllabus. Study once a day, then probe the next morning before further practice. Every policy has the same opportunities at each probe, including 109 before 28 April, or 163.5 minutes at [B3](../parameters.md#b3). Earlier exams mean fewer opportunities for everyone. Compute no forecasts from the actual exam date.
- **Course.** One equal-mark item per opportunity in the shortest [C44](../parameters.md#c44) window gives 30 items. Use known standard-normal difficulties as in [#286](286-initial-uncertainty.md), no prior recall, no prerequisites, [A9](../parameters.md#a9), one [B9](../parameters.md#b9) gain and [C13](../parameters.md#c13) discrimination. First study starts a good memory by construction. This optimistic simplification leaves [C43](../parameters.md#c43) open.
- **Choice.** For each item average the expected gain in ability × recall over the next H days or the remaining days of the announced interval. Choose the largest gain, first index on ties. Costs are equal. This daily sum approximates the [rolling integral](../decisions/0046-no-exam-date-long-term-retention.md). Use [ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md) without forecasting future reviews. FSRS weights the two review outcomes. A due field is unused. No target retention is imposed.
- **Hidden memory.** Use [C41 clocks](../../packages/sim/src/students.ts#L94-L151) at ordinary, double and half speed, plus the power-law alternative. The planner always uses ordinary FSRS. Probe marks sum the true chances on studied items. Probes never update practice. Average them over April or 17–28 April with equal weights, decreasing ranks or increasing ranks normalised to sum to one. An exact 28 April probe is evaluated separately. The narrow calendar knows both bounds. On 27 April, if the exam has yet to occur, only 28 April remains possible.
- **Scope.** The fixture and the two linear tilts are sensitivity cases. Real lessons, variable costs, weak prerequisites, other courses, missed days and retargeting on a new announcement could change the ranking. We deliberately withhold the exact date even after it appeared in March. The pilot is descriptive. No significance test was used.

## Results

Mean expected marks out of 30 over possible assessment dates with equal weights. Compare policies **within** each row. A later evaluation period changes both probe dates and available time.

| Dates | Hidden memory | 30 days | 90 days | 365 days | Calendar |
| --- | --- | ---: | ---: | ---: | ---: |
| April | Matched | 14.80052 | 14.80069 | 14.73075 | 14.80494 |
| April | Fast | 14.01036 | 14.05327 | 14.01885 | 13.98531 |
| April | Slow | 15.23511 | 15.21150 | 15.13867 | 15.20398 |
| April | Power | 14.07828 | 14.16095 | 14.24923 | 14.04231 |
| 17–28 April | Matched | 14.93411 | 14.92381 | 14.85390 | 14.93997 |
| 17–28 April | Fast | 14.11845 | 14.20755 | 14.17076 | 14.12404 |
| 17–28 April | Slow | 15.31419 | 15.30020 | 15.23395 | 15.29257 |
| 17–28 April | Power | 14.27518 | 14.33971 | 14.43553 | 14.23249 |

**Calendar bounds beat 90 days on the mean only when memory matched the planner.** With equal date weights, the [C78](../parameters.md#c78) calendar policy scored below 90 days in six of eight rows. It ranked last of four in three rows (fast memory over April and power-law memory over both periods).

For each learner subtract the 90-day uniform mean from the calendar uniform mean on the same dates. The calendar policy led for the following counts out of 16 simulated learners, with no ties.

| Dates | Matched | Fast | Slow | Power law |
| --- | ---: | ---: | ---: | ---: |
| April | 8 | 2 | 8 | 0 |
| 17–28 April | 8 | 3 | 6 | 0 |

In the matched April case, individual differences ranged from −0.09684 to +0.08082 marks. The small mean advantage hid losses for half the learners. These differences may be simulation noise. No minimum worthwhile change, superiority claim or adaptive rule is established.

Matched model, whole April. The first two columns reweight exactly the same probes. The last three describe the run through the scheduled assessment. Pool first-study days over started items and gaps over completed reviews only.

| Policy | Earlier dates | Later dates | 28 April | Mean first study day | Mean gap in days |
| --- | ---: | ---: | ---: | ---: | ---: |
| 30 | 14.71396 | 14.88708 | 15.01230 | 16.17745 | 26.39921 |
| 90 | 14.71649 | 14.88488 | 14.99504 | 16.17537 | 26.95020 |
| 365 | 14.64957 | 14.81192 | 14.94807 | 16.26931 | 27.40079 |
| Calendar | 14.72554 | 14.88434 | 14.98409 | 16.15031 | 25.42530 |

Every matched policy started 479 of 480 learner-items and completed 1,265 reviews. Averaging only first-study days would conceal the omission. Across all rows the two slow calendar policies reached every item. The others missed one each. Review spacing moved more than first exposure in this near-saturated course. With earlier dates calendar led 30 days by about 0.012 marks in the matched April comparison. With later dates it trailed by about 0.003.

## What spacing experiments can tell us

Accessed 16 December 2026. The following studies concern scheduled delays. None estimates the distribution of unknown exam dates. Conflicts of interest unverified.

- Nicholas J. Cepeda, Edward Vul, Doug Rohrer, John T. Wixted and Harold Pashler (2008). [Spacing effects in learning: A temporal ridgeline of optimal retention](https://doi.org/10.1111/j.1467-9280.2008.02209.x). *Psychological Science* 19(11), 1095–1102. Read the [archived PDF](https://github.com/TommyHavana/moevec/blob/d1e2066cde71b40c549ebd8237ed2239317eb7f0/editorial/articles/E1.6.05/sources/cepeda2008-york.pdf) and [discussion](https://github.com/TommyHavana/moevec/blob/d1e2066cde71b40c549ebd8237ed2239317eb7f0/editorial/articles/E1.6.05/sources/cepeda2008-york.txt#L597-L602). Direct York and DOI access failed. Peer-reviewed randomised comparison, 1,354 completers across 26 conditions, 32 facts and one review session. At post-review delays of 7, 35, 70 and 350 days the best tested recall gaps were 1, 11, 21 and 21 days. The decline past the peak was gentler. In Fig. 3a the longest gap at the shortest delay still appears worse than immediate review. That is a visual comparison only. Attrition increased with delay. Moderate confidence for this task. A later review of a fact before a fixed exam shortens the remaining delay and may miss the exam entirely.
- Mohammad Khajah, Robert Lindsey and Michael Mozer (2013). [Maximizing Students’ Retention Via Spaced Review: Practical Guidance From Computational Models Of Memory](https://escholarship.org/uc/item/94s06773). *Proceedings of the Annual Meeting of the Cognitive Science Society* 35, 758–763. Read the [archived conference text](https://github.com/anselmrothe/dtm/blob/e752f646904f8f9dd6764019747b7c59dcbca63b/text_data/volume_35/Maximizing%20Students%20Retention%20Via%20Spaced%20Review%20Practical%20Guidance%20From%20Computational%20Models%20Of%20Memory.txt#L780-L793). Across ten weekly blocks, two models, 105 parameter scenarios, three review starts and three final delays, neither model showed strong support for increasing the optimal lookback with delay. Long lookbacks can concentrate early reviews on the first block. Useful mechanistic counterexample, limited confidence for learners. The 1,890 conditions simulate separate new and review slots at fixed deadlines.

## Implementation implications

The [learner schema](../../packages/core/src/learner/types.ts#L58) accepts an optional date. [Scoring](../../packages/core/src/selector/score.ts#L129) needs a date. The existing [simulation](../../packages/sim/src/simulate.ts#L118-L132) uses the exam for both available time and forecasting, and [passes the date to scoring](../../packages/sim/src/simulate.ts#L243-L246). Moving that input to simulate an unknown date would disclose the answer. This experiment separates the two clocks. [#114](https://github.com/Mosaic-Labs-Dev/vanilla/issues/114) should check both the forecast and the score for leakage. Revisit H only after independent date reports and held-out comparisons on less saturated courses, including unequal practice time. No production path or accepted decision changed.
