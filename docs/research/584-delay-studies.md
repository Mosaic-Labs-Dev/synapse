# Do delays change learning beyond the practice time lost?

Follow-up to [the waiting-time audit](496-question-waits.md) for [#584](https://github.com/Mosaic-Labs-Dev/vanilla/issues/584). A pause while a display refreshes, an interruption inside an explanation and a wait after a learner asks for the next question can occupy the same number of seconds yet intervene at different points in learning. Estimating [C90](../parameters.md#c90) requires knowing what was delayed and what outcome was measured.

**Leave C90 unset.** The four leads do not establish a tolerable delay between questions. For [#487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487), compare the practice displaced by waiting before modelling any further effect on focus or abandonment.

## Access and independence

On 16 December 2026 this build environment’s proxy refused connections to the [four leads](496-question-waits.md#online-learning-and-screen-updates) before the publishers responded. [Issue #584](https://github.com/Mosaic-Labs-Dev/vanilla/issues/584) records an HTTP 200 for the ASEE conference PDF elsewhere, with font encoding that frustrated text extraction. A [reviewer](https://github.com/Mosaic-Labs-Dev/vanilla/pull/613#pullrequestreview-6382140017) reports browser access to the ASEE landing page and ERIC record with a full-text link. The details attributed to that review below remain independently **unverified** in this audit. None of the four provides a defensible numerical threshold for C90.

### What the Fourier experiment measured

J. Squire, V. Walsh, H. F. Bush, G. Sullivan and A. English (2007), [Results from a multi-center investigation of the effect of network latency on pedagogic efficacy](https://peer.asee.org/1824), ASEE conference paper AC 2007-628, [DOI 10.18260/1-2--1824](https://doi.org/10.18260/1-2--1824). Bibliography and design below follow the issue and review.

The reviewer reports 281 students from four universities and one high school, randomly assigned under double blinding to eight delays spanning 0–420 ms. Students moved a control in a Fourier-analysis lesson and waited for the screen to update. The study measured tutorial answers, perceived comprehension and enjoyment. Reported piecewise-linear fits put the change in slope near 300 ms for self-ratings and 60 ms (±30 ms) for objective comprehension. The meaning of ±30, uncertainty in the other fit, effects on scores, exclusions and durability remain unchecked. A fitted bend cannot establish a safe limit. Confidence in transfer is **low** even if every estimate is confirmed. Delaying the visible result of a manipulation can disrupt the very relationship the student is trying to learn. C90 concerns the gap after one task ends and before another begins.

H. Francis Bush, James Squire, Gerald Sullivan, Vonda Walsh, Anthony English and Rosie Bolen (2008), [An Investigation of the Effect of Network Latency on Pedagogic Efficacy: A Comparison of Disciplines](https://eric.ed.gov/?id=EJ1056383), *Contemporary Issues in Education Research* 1(4), 11–26. The issue and reviewer describe ERIC’s peer-reviewed designation. The [full text linked by ERIC](https://files.eric.ed.gov/fulltext/EJ1056383.pdf) remains unread here. The [earlier abstract check](496-question-waits.md#online-learning-and-screen-updates) suggests lower tolerance among engineering and science students. That result does not supply a between-question effect.

Treat the 2007 paper, the [second ASEE lead](https://coed.asee.org/wp-content/uploads/2020/08/11-Results-for-a-Multi-Center-Investigation-of-the-Effects-of-Network-Latency-and-Pedagogic-Efficacy.pdf) and the 2008 article as **potentially overlapping**. Five shared surnames alone cannot establish reuse. Compare enrolment dates, schools, counts by discipline, task versions, delay arms and exclusion rules in the methods and tables. Until then, do not pool participants or count replications. Funding and conflicts are unverified.

### Other leads

- **INSEAD.** #584 reports a 403 on automated access. This audit also failed to retrieve Crossref metadata. A lower engagement count in a fixed session could arise simply because fewer questions fit. Verify whether the delay interrupted active work and how many opportunities each group had.
- **Memorial.** #584 reported a bot challenge. Even if a nonsignificant achievement difference were confirmed, assessing equivalence would require an interval estimate and a justified margin. Outcomes among finishers alone cannot reveal how many learners left.
- **Second ASEE report.** #584 reports HTTP 503. Population, timing, outcomes and estimates for these three reports remain unverified. No claim about availability elsewhere follows.

## What could distinguish time loss from harm?

The [related experiments in the earlier audit](496-question-waits.md#when-the-delay-changes-what-students-do) caution against assuming every delay harms learning. Some successful participants needed fewer trials when accessing features took longer. Delaying corrective feedback improved later recall in one experiment. Both interventions changed what learners did during the delay. Neither estimates the effect of an empty wait.

[ADR-0032](../decisions/0032-heavy-formats-prepared-ahead.md) provides alternative questions during rendering. [Proposed ADR-0037](../decisions/0037-runtime-model-bursts.md) overlaps generation with answering. Under either design, a learner can experience no wait during a long operation. Measure only the interval during which the learner is ready but no valid next action is available.

The [simulator loop at 0ea2335](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0ea2335fd84ebd2dc16f88c7de1e688ddb208eff/packages/sim/src/simulate.ts#L144-L212) spends one budget on work and breaks. Work reduces focus and breaks credit recovery. The optional final question after a miss runs outside the budget loop. In a timing-only comparison, apply the [budget check](496-question-waits.md#timing-control) to that question too. Charge each exposed gap once, hold both focus estimates fixed and keep the gap out of answer time. If time expires before display, record no attempt. This static check establishes the code paths only.

Compare equal elapsed budgets to estimate the cost including displaced practice. Separately match practice opportunities and retention intervals to test an additional learning effect. Retain exits and failed deliveries in both comparisons. No learner records or observed client timings were used here.

### A timing control for the simulator

The [FSRS implementation](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0ea2335/packages/core/src/model/fsrs.ts#L94-L146) forecasts recall continuously but counts whole elapsed days when updating a memory. In a synthetic boundary check with the shipped B6 weights, start with a Good at time zero. Review at 86,399 seconds or 86,400 seconds and evaluate recall two days after each review. Pass 0.9 for the unused due-date target. These times deliberately straddle the existing day boundary.

| Second grade | One second before the boundary | At the boundary |
| --- | ---: | ---: |
| Good | 0.909493 | 0.964046 |
| Again | 0.823265 | 0.794867 |

These are model predictions. The direction reverses with the grade. Match prior review intervals as well as the final retention delay, or report boundary crossings separately. Otherwise the update rule alone can mimic a gain or loss from waiting. Count starts and failed first displays separately because [the simulator](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0ea2335/packages/sim/src/simulate.ts#L183-L212) counts a session only once a question has been asked.
