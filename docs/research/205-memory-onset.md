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

Each synthetic learner faces six histories. Cross an initial Good or Again with no repeat, another Good or another Again. The first attempt was ten days ago, the optional repeat three days after that, and the exam is in three weeks. These examples reuse the [selector fixture](../../packages/core/test/score.test.ts) and [FSRS spacing test](../../packages/core/test/fsrs.test.ts). All observations have clear retrieval verdicts. Subsequent grades are identical for all rules ([B24](../parameters.md#b24)).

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
