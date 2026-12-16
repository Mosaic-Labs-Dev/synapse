# Can a selected option stand in for recall?

[Research #338](https://github.com/Mosaic-Labs-Dev/vanilla/issues/338) · [Decision #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md) · [B24](../parameters.md#b24)

## What option count can tell us

Let R mean the learner could have produced the answer without seeing the options, C a correct choice, and W a wrong choice. For one valid response to a single-key question, write p = P(R), s = P(C given R), g = P(C given no R). For outcomes of positive probability, Bayes' rule gives

- P(R given C) = ps / [ps + (1 − p)g]
- P(R given W) = p(1 − s) / [p(1 − s) + (1 − p)(1 − g)].

Take [the example in #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209#issuecomment-7758234257). If p = 0.9, recall always gives the right choice and everyone else guesses uniformly among four options, the posteriors are 36/37 and zero. The zero follows from assuming no slips. The first result assumes every non-recaller guesses blindly. [A1](../parameters.md#a1) supplies 1/k for such guesses only. Recognising the key or eliminating distractors can raise g. A misleading lure can lower it. If s = g, neither answer moves p, however many options there are.

For the special model s = 1 and g = 1/k with 0 < p < 1, reaching a hypothetical current-recall probability t after a correct answer requires k ≥ t(1 − p) / [p(1 − t)] for 0 < t < 1. There is no universal k as p approaches zero. Neither a prior nor a target is established here. Even knowing R would leave the effect of practice, feedback and delay on later recall unresolved.

## What the code can observe

At [d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5ef), the [question spec](../../packages/core/src/queue/types.ts) validates distinct options and an answer index ([A12](../parameters.md#a12)). The [marker contract](../../packages/core/src/marking/result.ts) records credit and marking confidence per item. [Migration 0002](../../packages/core/migrations/0002_sessions_attempts_marks.sql) has an answer-level guess flag. These fields cannot establish whether the learner retrieved an answer before the options appeared or received help for one part. [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) tracks missing evidence.

In [the simulator](../../packages/sim/src/simulate.ts), `answer` multiplies an [IRT probability](../../packages/core/src/model/irt.ts) with a four-option guessing floor by recall, prerequisites and focus. This product can fall below the floor. Both the hidden review and `learnFromAnswer` already pass Good for correct and Again for wrong on existing memories. Testing that mapping against its own simulated labels would be circular.
