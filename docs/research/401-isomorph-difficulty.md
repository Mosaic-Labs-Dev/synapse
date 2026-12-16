# Can a practice question match a reserved exam part in difficulty?

[Research #401](https://github.com/Mosaic-Labs-Dev/vanilla/issues/401) · [C32](../parameters.md#c32) · [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md)

## What the timed attempt can tell us

Suppose the original has difficulty b, the practice variant b + d and the learner's effective ability changes by h between practice and the timed sitting. For a single skill with the same format, guessing floor and positive discrimination, the [IRT model](../../packages/core/src/model/irt.ts) uses these two gaps:

- Practice uses θ − b − d.
- The later original uses θ + h − b.

The difference is h + d. Even knowing both probabilities exactly would leave learning, forgetting or a change in conditions indistinguishable from difficulty drift without an independent constraint on h. One response per question adds sampling noise. Holding ability fixed by assumption would remove that ambiguity, but a correct answer and a miss still give no finite estimate of both free difficulties by maximum likelihood. [#155](155-question-difficulty.md#what-one-learner-can-tell-us) covers the ability scale.

To reproduce from the repository root with Node 24, compare a harder variant at constant ability to equal questions with learning. The inputs use [IRT test settings](../../packages/core/test/irt.test.ts) and [#155's unit shift](155-question-difficulty.md#what-one-learner-can-tell-us) as illustrations only.

```sh
node --import tsx --conditions=development --input-type=module <<'JS'
import { chanceCorrect, updateAbilityWith } from "./packages/core/src/model/irt.ts";
const prior = {mean: 0, uncertainty: 1.5};
for (const guessing of [0, 1/4]) {
  const q = difficulty => ({difficulty, discrimination: 1, guessing});
  for (const [ability, variant] of [[0, 1], [-1, 0]]) {
    console.log(guessing, chanceCorrect(ability, q(variant)), chanceCorrect(0, q(0)));
  }
  for (const b of [0, 1]) {
    console.log(b, updateAbilityWith(prior, q(b), 1).mean, updateAbilityWith(prior, q(b), 0).mean);
  }
}
JS
```

Both histories give the same practice and timed success probabilities, respectively **0.2689 and 0.5000** for free text and **0.4517 and 0.6250** for four choices. Yet the difficulty supplied to the update matters. For a correct free-text response, assigning b = 0 instead of 1 moves the posterior mean to **0.7953** instead of **1.0876**. For a miss the corresponding means are **−0.7953** and **−0.5339**. These are conditional updates with the same prior, before learning. They illustrate the cost of misassigning difficulty. A correctly estimated harder variant need not cause that error.
