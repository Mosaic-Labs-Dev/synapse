# What does a half mark tell us about ability?

[Research question #289](https://github.com/Mosaic-Labs-Dev/vanilla/issues/289) · [C69](../parameters.md#c69) · [Proposed ADR-0071](../decisions/0071-ability-update-moment-matching.md)

## The observation in core

[Each tested item](../decisions/0039-per-item-marking.md) gets its own rubric part. The
[question](../../packages/core/src/queue/types.ts) allows any positive mark weight.
The [marker](../../packages/core/src/marking/result.ts) returns a share `s` in [0, 1]
and separate confidence. [Storage](../../packages/core/migrations/0002_sessions_attempts_marks.sql)
allows real weights and shares. Even a one-mark part can represent half credit.
A weighted rubric need not describe a count of independent trials.

[updateAbilityWith](../../packages/core/src/model/irt.ts) multiplies each prior
grid weight by `p^s (1−p)^(1−s)`, where `p` is the question's chance correct at
that ability. For binary responses this is the Bernoulli likelihood. As weights for
the three possible scores 0, ½ and 1, the factors sum to `1 + √(p(1−p))`.
The missing normalisation depends on ability. Normalising the **grid over ability**
does nothing to fix that. For fractional scores the rule is a quasi-likelihood.
It specifies no probability of earning half credit.

## Matched check on uncertainty

The [reference test](../../packages/core/test/irt.test.ts) changes the prior mean
and question difficulty between the correct and partial examples. Hold them both
at zero instead, with starting SD 1.5, discrimination 1 and free-text guessing
floor 0 as in that test. On [d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5efaceaa92d3dd15c31279a437fa4e7e73e6),
the core SD is 1.2718 after either binary outcome, 1.2564 after 0.6 and 1.2557
after a half. A half leaves the mean at zero by symmetry yet narrows the estimate.

Suppose a two-mark part earns one mark. In each hypothetical observation model
below, symmetry again gives mean zero. Integrating the squared error of that
estimate conditional on the half mark gives these root mean squared errors in
logits. These are mathematical checks with an assumed normal prior. No student
answers were measured.

| Weight for a half mark | Conditional error or reported SD |
| --- | ---: |
| C69, `√(p(1−p))` | 1.2557 (reported SD) |
| Two independent equal-probability marks, `2p(1−p)` | 1.0888 |
| Partial credit model with equal step difficulties, `p(1−p)/(1−p(1−p))` | 1.0441 |
| Marker always awards half, independent of ability | 1.5000 |

Thus C69 can overstate the remaining uncertainty for informative marks or
understate it for uninformative ones. Agreement with the grid only checks the
arithmetic. Calibration on real marks remains **unverified**.

Run from the repository root with Node 24. The independent integration follows
the reference test's 200,001 points over ±10 SD. The four factors follow table order.

```sh
node --import tsx --input-type=module <<'JS'
import { updateAbilityWith } from "./packages/core/src/model/irt.ts"
const prior = { mean: 0, uncertainty: 1.5 }
const q = { difficulty: 0, discrimination: 1, guessing: 0 }
for (const s of [0, 0.5, 0.6, 1]) console.log(s, updateAbilityWith(prior, q, s))
for (const factor of [
  p => Math.sqrt(p * (1 - p)),
  p => 2 * p * (1 - p),
  p => p * (1 - p) / (1 - p * (1 - p)),
  p => 1
]) {
  let mass = 0, second = 0
  for (let i = -100000; i <= 100000; ++i) {
    const z = i / 10000, theta = prior.uncertainty * z
    const w = Math.exp(-z * z / 2) * factor(1 / (1 + Math.exp(-theta)))
    mass += w
    second += w * theta * theta
  }
  console.log(Math.sqrt(second / mass))
}
JS
```
