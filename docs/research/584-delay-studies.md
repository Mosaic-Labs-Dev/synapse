# Do delays change learning beyond the practice time lost?

Follow-up to [the waiting-time audit](496-question-waits.md) for [#584](https://github.com/Mosaic-Labs-Dev/vanilla/issues/584). A pause while a display refreshes, an interruption inside an explanation and a wait after a learner asks for the next question can occupy the same number of seconds yet intervene at different points in learning. Estimating [C90](../parameters.md#c90) requires knowing what was delayed and what outcome was measured.

**Leave C90 unset.** The four leads do not establish a tolerable delay between questions. For [#487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487), compare the practice displaced by waiting before modelling any further effect on focus or abandonment.

## Access and independence

On 16 December 2026 the connection proxy refused HTTPS connections to all four [source links and reported findings](496-question-waits.md#online-learning-and-screen-updates) with HTTP 403 during CONNECT, before a publisher or repository responded. Access elsewhere and the publishers’ access policies remain unknown. No full report or verified abstract was available for these leads. Bibliographic details, sample sizes, ages, methods, effect estimates, uncertainty, peer review, funding and conflicts remain independently **unverified**. The evidence rating for a threshold is **none** for each lead.

- **INSEAD.** The proxy also refused a Crossref title lookup. A lower engagement count in a fixed session could arise simply because fewer questions fit. Verify whether the delay interrupted active work and how many opportunities each group had.
- **ASEE.** Both PDF requests failed again on retry. Landing page and metadata checks yielded no usable content. The author attribution for paper 1824 shares five surnames with the separate [Bush et al. abstract record](https://eric.ed.gov/?id=EJ1056383) discussed in the earlier audit. Compare sites, recruitment dates, tasks and timing conditions before counting these as independent samples. The archived abstract concerns tolerance while a screen updates. It cannot establish an effect on achievement between questions.
- **Memorial.** Even if a nonsignificant achievement difference were confirmed, assessing equivalence would require an interval estimate and a justified margin. Outcomes among finishers alone cannot reveal how many learners left.

## What could distinguish time loss from harm?

The [related experiments in the earlier audit](496-question-waits.md#when-the-delay-changes-what-students-do) caution against assuming every delay harms learning. Some successful participants needed fewer trials when accessing features took longer. Delaying corrective feedback improved later recall in one experiment. Both interventions changed what learners did during the delay. Neither estimates the effect of an empty wait.

[ADR-0032](../decisions/0032-heavy-formats-prepared-ahead.md) provides alternative questions during rendering. [Proposed ADR-0037](../decisions/0037-runtime-model-bursts.md) overlaps generation with answering. Under either design, a learner can experience no wait during a long operation. Measure only the interval during which the learner is ready but no valid next action is available.

The [simulator loop at 0ea2335](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0ea2335fd84ebd2dc16f88c7de1e688ddb208eff/packages/sim/src/simulate.ts#L144-L212) spends one budget on work and breaks. Work reduces focus and breaks credit recovery. The optional final question after a miss runs outside the budget loop. In a timing-only comparison, apply the [budget check](496-question-waits.md#timing-control) to that question too. Charge each exposed gap once, hold both focus estimates fixed and keep the gap out of answer time. If time expires before display, record no attempt. This static check establishes the code paths only.

Compare equal elapsed budgets to estimate the cost including displaced practice. Separately match practice opportunities and retention intervals to test an additional learning effect. Retain exits and failed deliveries in both comparisons. No learner records or observed client timings were used here.
