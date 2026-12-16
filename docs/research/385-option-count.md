# How many choices should a generated question offer?

[Research question #385](https://github.com/Mosaic-Labs-Dev/vanilla/issues/385) concerns the number of options *k*, including the correct answer, for [generated questions](https://github.com/Mosaic-Labs-Dev/vanilla/issues/97).

## What the code assumes

- **Before generation.** [Proposed ADR-0072](../decisions/0072-selector-v1-working-choices.md) assumes four options. The [selector](../../packages/core/src/selector/score.ts) uses a guessing floor of 0.25 for multiple choice when predicting success on a taught item without a memory. The [simulator](../../packages/sim/src/simulate.ts) uses 0.25 both to simulate the answer and to update the belief. These paths cannot compare option counts as written.
- **At generation.** The [v1 schema](../../packages/core/src/queue/types.ts) requires at least two distinct options after trimming and one valid answer index ([A12](../parameters.md#a12)). It does not check whether a learner might believe each distractor. The minimum is a structural constraint.
- **After generation.** [A1](../parameters.md#a1) gives a uniform blind guess a chance of 1/k. [`guessingFloor`](../../packages/core/src/model/irt.ts) uses the actual option array length. [#291](https://github.com/Mosaic-Labs-Dev/vanilla/issues/291) asks storage to round-trip that length or the options with the attempt. Replaying an attempt needs the displayed count even if the generation target changes. Missing choices currently give a floor of zero, so a legacy record without choices cannot recover the original floor. Difficulty ([C4](../parameters.md#c4)) is a separate input and `questionParams` throws when it is null.
