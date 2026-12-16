# When should an item get its first FSRS state?

[C43](../parameters.md#c43) asks when to start modelling forgetting on a directly tested item. [B24](../parameters.md#b24) asks how to grade a review once a memory exists. Those questions need separate tests. An initial failure can be evidence about ability whether or not it starts a memory.

## What the simulator assumes

In [the simulated learner](../../packages/sim/src/simulate.ts), `answer` starts a new memory on a correct answer. In the same file, `learnFromAnswer` starts the selector's estimate on the same event. Both start even when the item could have been guessed. For a blind choice among four equally likely options, a correct answer has probability one in four ([A1](../parameters.md#a1)). A simulation in which the two mechanisms agree by construction cannot independently validate that assumption.

There is a second distinction. For an item without memory, [the exam model](../../packages/sim/src/students.ts) gives zero credit in `trueOwnChance`, while [the selector](../../packages/core/src/selector/score.ts) projects a fresh Good in `projectRecall`. That projection is a planning convention. It is unsafe to drop cases without a memory when comparing predictions. Compare each rule on the same later direct tests, including cases where it withheld an update.

[ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md) separates practice from review. The first memory changes which kind of gain the selector expects. Check both the prediction and the next study choice. A better prediction alone does not show a gain in exam marks per minute.

## Controlled examples

Run the [offline comparison](../../packages/sim/test/memory-onset.test.ts) with Node 24 from the repository root.

```sh
npm test -- packages/sim/test/memory-onset.test.ts --reporter verbose --silent=false
```

Each synthetic learner faces six histories. Cross an initial Good or Again with no repeat, another Good or another Again. The first attempt was ten days ago, the optional repeat three days after that, and the exam is in three weeks. All dates and ability inputs are synthetic. These examples reuse the [selector fixture](../../packages/core/test/score.test.ts) and [FSRS spacing test](../../packages/core/test/fsrs.test.ts). All observations have clear retrieval verdicts. Subsequent grades are identical for all rules ([B24](../parameters.md#b24)).

- **First attempt** initializes on either grade, including an initial Again.
- **First recall** waits for the first Good.
- **Personalized** chooses whichever of those two rules had lower mean squared probability error on this learner's earlier items. Ties retain first recall. This small example illustrates the cost of choosing a rule from sparse outcomes. Its size and criterion are not adoption thresholds.

Hold ability, question difficulty and all [B6](../parameters.md#b6) weights fixed. Predict an unassisted free response at the exam date with no intervening practice. Multiply [IRT success](../../packages/core/src/model/irt.ts) by FSRS recall, counting absent memory as zero as in [the exam model](../../packages/sim/src/students.ts). This strong assumption penalizes withholding an update if feedback taught anything. It does not imply a student without a stored history knows nothing.

Vary the hidden learner independently of the rule being tested. Two extreme worlds deliberately generate the exam probabilities of each fixed rule. The third uses [PowerLawMemory](../../packages/sim/src/students.ts), adding a trace on every attempt regardless of success. Its constants are inherited guesses. Each history has equal weight as a diagnostic case. The earlier and later panels use distinct items with identical relative schedules. Conditional on each world, integrate over all 64 possible binary outcome vectors for the earlier panel, assuming independent outcomes. Choose the personalized rule using those earlier labels alone. Compute expected Brier loss on fresh outcomes analytically. For success probability q and prediction p, the loss is q(1 − p)² + (1 − q)p².

| Hidden learner | First attempt | First recall | Personalized | Chance of choosing first attempt | Personalized picks differing from first recall, v1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| FSRS after recall | 0.2062 | 0.1540 | 0.1540 | 0% | 0% |
| FSRS after any graded attempt | 0.2331 | 0.2853 | 0.2522 | 63.4% | 21.1% |
| Power law after any graded attempt | 0.2511 | 0.3381 | 0.2675 | 81.1% | 27.0% |

**The preferred fixed rule reverses.** The first two rows are positive controls, since the matching predictor has the true probabilities. The third shows the cost of assigning zero after a failure when every practice leaves a trace. The personalized rule can pick the worse option even with the same distribution of earlier and later items.

Separately, call the [core selector](../../packages/core/src/selector/score.ts) today with each history against an equal-weight item freshly rated Good. Use mean ability to remove sampling variation. Under [C37](../parameters.md#c37) v0 (no planned reviews), the two fixed rules differed on **zero of six** next picks. Under v1 (planned reviews), they differed on **two of six**, after Again alone or Again followed by Again. First recall picked the target for practice. First attempt picked the alternative. The same histories mean these counts are identical in all three worlds. No pick is applied to the prediction panel.

This measures a change in what gets studied for the exam, not an improvement in exam marks. The fixture omits ability learning, fatigue, prerequisite interactions and differences in question difficulty. Its examples have no sampling interpretation. Run the full equal-time comparisons across learner models in [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) before shipping a selection change.

## What can be inferred from existing work?

Sources checked on 16 December 2026. Evidence ratings apply to the indicated claims. None of these sources establishes the first day on which a multi-step exam item should receive an FSRS state.

### Flashcards and language practice

- **Anki contributors (2025), [Anki Manual, Studying, answer buttons](https://github.com/ankitects/anki-manual/blob/deee69c857fd6d5f55c12939d0797ddb2a36aced/src/studying.md#L61-L77).** Official guidance, read at the linked revision. A learner can use Again for failure and Good for success, judging partial responses against the real task. Strong for self-rating semantics. This maintainer guidance provides no independent sample or test on automatically scored responses.
- **Open Spaced Repetition contributors (2026), [py-fsrs 6.3.4, Scheduler](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L276-L296).** The implementation initializes stability and difficulty from the first rating, [including the first weight for Again](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L664-L679). Strong for what the software permits. The pinned maintainer code and [local reference cases](../../packages/core/test/fsrs.test.ts) make this reproducible. No learner sample or independent evidence identifies the right first event in an exam problem. A failure followed by teaching could establish a trace even before successful recall.
- **Settles, B. & Meeder, B. (2016), [A Trainable Spaced Repetition Model for Language Learning](https://github.com/duolingo/halflife-regression/blob/0041df0dcd436bf1b4aa7a17a020d9c670db70d8/settles.acl16.pdf), Proceedings of the 54th Annual Meeting of the Association for Computational Linguistics, 1848–1858, §§3–4, Table 2.** Full paper accessed. Peer-reviewed conference study at Duolingo, with a product interest. On 12.9 million student-word traces, the authors trained on the first 90% and tested on the remainder. Half-life regression had lower mean absolute error than Leitner (0.128 versus 0.235) but slightly lower AUC (0.538 versus 0.542). Code is public. The fit was not repeated. Moderate for checking probability error and ranking separately. Weak for onset because the study used historical vocabulary sessions across learners and predates FSRS-6. Neither the sample nor the endpoint establishes when an exam skill becomes retrievable.

### Failed attempts, feedback and delayed tests

- **Cairney et al. (2025 repository revision), [Examining the Role of Post-Retrieval Feedback and Learning in Autistic Adults, experiment 2 analysis](https://github.com/briannacairney/Retrieval_Practice/blob/c4a18fe855dab6617511d0d4ceca8c6696c6da4f/Exp2_GLMMs.R#L10-L30).** Public R code for work described as in preparation at that revision. The second logistic mixed model tests final accuracy against feedback, group and practice accuracy, with a participant intercept. The [repository](https://github.com/briannacairney/Retrieval_Practice/tree/c4a18fe855dab6617511d0d4ceca8c6696c6da4f) identifies adult groups and word pairs. This motivates separating initial failure with feedback from failure without it. Only methods checked. The code references a separate data file. Sample size, model estimates, peer review and conflicts unverified. Weak for design, no directional claim.
- **Hopper, W. (2018), [FAM, Switch Cue Keep Target Summary](https://github.com/wjhopper/FAM/blob/8c6e8273131030abd01ce4be4b80d599be48fbc6/vignettes/SCKT.Rmd#L130-L150).** Public research software, one of three [retrieval practice experiments](https://github.com/wjhopper/FAM/tree/8c6e8273131030abd01ce4be4b80d599be48fbc6). The conditional analysis distinguishes untested, previously correct and previously incorrect cue-target pairs. The chunk is disabled. No estimates reproduced or effect inferred. Sample size, publication status and conflicts unverified. Weak for transferring methods across tasks. For exam work, keep absence of a probe distinct from a failed probe.
- **Rowland, C. A. (2014), [The effect of testing versus restudy on retention, a meta-analytic review of the testing effect](https://doi.org/10.1037/a0037559), Psychological Bulletin, 140(6), 1432–1463.** Secondary access through [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md), which summarizes a peer-reviewed meta-analysis as finding benefits of practice with feedback even at low initial success. Primary tables, sample, replication materials and conflicts unverified here. Weak for C43. A group-level testing benefit does not establish a memory in every failed trial. It does argue for testing an earlier start as a serious alternative.

## Within-learner validation

For [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) in [#81](https://github.com/Mosaic-Labs-Dev/vanilla/issues/81), test first clear unaided retrieval as a reference. This is a reversible design judgement, **unverified**. A wrong calculation can coexist with correct retrieval of a formula. On a partial answer, require the item's own verdict. Preserve a failure before a hint as a distinct observation, and do not call an assisted correction an unaided recall. Defer guesses, disputed or missing evidence and unclassified partial credit under [ADR-0077](../decisions/0077-fsrs-review-grades.md). A raw first answer without a retrieval verdict cannot be graded under that contract. The experiment's first attempt means the first **gradable** attempt.

1. Record ordered direct trials, help, feedback, guess flags, per-item retrieval verdicts, timing and reasons for deferral under [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244). Do not infer assistance from a missing flag. Retain earlier failures for ability estimation and replay.
2. Use only this learner's earlier sessions to choose a candidate. Freeze the choice before a later evaluation period. Recompute both fixed alternatives on the same earlier histories. Hold ability estimates, post-onset grades and weights fixed between policies at each comparison. Keep close variants of a question together when forming evaluation groups. Never use another student's answers ([ADR-0006](../decisions/0006-per-student-data-only.md)).
3. Predict each later unassisted test before observing it. Include targets following deferrals. Report Brier loss, calibration, update coverage, missing targets and paired uncertainty by session and item family. Separate outcomes by delay, format, prior success and feedback. Repeat with an alternative forecast for items lacking a memory, such as ability alone. If data are sparse or rankings disagree, leave C43 unset.
4. Historical logs reflect the previous selector. Test changes to exam marks per minute at equal budgets under independent hidden learning rules in [#299](https://github.com/Mosaic-Labs-Dev/vanilla/issues/299). The required sample and improvement remain unknown. See [proposed ADR-0087](../decisions/0087-memory-onset.md) and [#300](https://github.com/Mosaic-Labs-Dev/vanilla/issues/300).
