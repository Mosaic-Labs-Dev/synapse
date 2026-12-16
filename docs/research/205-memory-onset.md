# When should an item get its first FSRS state?

[C43](../parameters.md#c43) asks when to start modelling forgetting on a directly tested item. [B24](../parameters.md#b24) asks how to grade a review once a memory exists. Those questions need separate tests. An initial failure can be evidence about ability whether or not it starts a memory.

## What the simulator assumes

In [the simulated learner](../../packages/sim/src/simulate.ts), `answer` starts a new memory on a correct answer. In the same file, `learnFromAnswer` starts the selector's estimate on the same event. Both start even when the item could have been guessed. For a blind choice among four equally likely options, a correct answer has probability one in four ([A1](../parameters.md#a1)). A simulation in which the two mechanisms agree by construction cannot independently validate that assumption.

There is a second distinction. For an item without memory, [the exam model](../../packages/sim/src/students.ts) gives zero credit in `trueOwnChance`, while [the selector](../../packages/core/src/selector/score.ts) projects a fresh Good in `projectRecall`. That projection is a planning convention. It is unsafe to drop cases without a memory when comparing predictions. Compare each rule on the same later direct tests, including cases where it withheld an update.

[ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md) separates practice from review. The first memory changes which kind of gain the selector expects. Check both the prediction and the next study choice. A better prediction alone does not show a gain in exam marks per minute.
