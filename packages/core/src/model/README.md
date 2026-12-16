# Updating ability at the ends of the logistic curve

[The ability update](irt.ts) uses the [3PL model](../../../../docs/decisions/0010-student-model-irt.md) on the fixed grid in [proposed ADR-0071](../../../../docs/decisions/0071-ability-update-moment-matching.md). With logit `x = discrimination × (ability − difficulty)` and [guessing floor g](../../../../docs/parameters.md#a1), the two probabilities are

```text
p     = (g + exp(x)) / (1 + exp(x))
1 − p = (1 − g)      / (1 + exp(x))
```

At large positive logits the reported probability can round to one. At large negative logits with no guessing it can round to zero. Taking logs of that rounded result loses the relative likelihood of the grid points. Even a term with coefficient zero then produces `0 × −Infinity = NaN` ([#326](https://github.com/Mosaic-Labs-Dev/vanilla/issues/326)).

## Computing the weights

For [score s](../../../../docs/parameters.md#c69), use `s log(p) + (1 − s) log(1 − p)`. The term `(1 − s) log(1 − g)` is constant across the grid and cancels in normalization. Factoring out `exp(x)` in the positive half gives the following equivalent log weights before adding the log prior.

| Logit | Log likelihood up to the common term |
| --- | --- |
| x ≥ 0 | `s log1p(g exp(−x)) − (1 − s) x − log1p(exp(−x))` |
| x < 0, g = 0 | `s x − log1p(exp(x))` |
| x < 0, g > 0 | `s log(g + exp(x)) − log1p(exp(x))` |

If the whole grid lies on one side of zero, the coefficient of the linear term is the same at every point. Use the logit **offset from the prior mean** in that term. This removes a second common constant before it can swamp the log prior at very large finite difficulties. Neither transformation clips probabilities or changes the grid.

## Limits and checks

`updateAbilityWith` expects finite numbers. [Ability uncertainty](../learner/types.ts) and [discrimination](../../tunables.yaml) must be nonnegative, the guessing floor must lie in [0, 1), and the score must lie in [0, 1]. A zero-uncertainty prior stays fixed. [Stored questions](../queue/types.ts) still need a difficulty estimate for `updateAbility`.

The update computes the mean and standard deviation in grid units before transforming back to the ability scale. This avoids subtracting two large, nearly equal second moments. The standard deviation is the length of the centered deviations weighted by square roots of the normalized weights. It can remain representable when the variance rounds to zero.

Invalid inputs, overflow in the logit center, span or grid endpoints, and non-finite output moments raise `RangeError`. For a positive prior uncertainty all points have positive likelihood at finite logits. If the computed standard deviation underflows to zero, the update raises the same error so later answers cannot inherit false certainty. A mean shift smaller than the spacing of representable numbers can still round away.

### Reproduce the [tail fixtures](../../test/irt.test.ts)

These synthetic cases use [A9, B1 and C13](../../../../docs/parameters.md) and the two difficulties from #326. The reference calculation uses Python's decimal arithmetic and direct probabilities. It checks the discrete grid only. The initial spread, slope and fractional credit rule remain unverified.

```python
from decimal import Decimal as D, getcontext
from itertools import product

getcontext().prec = 400
for d, g, s in product([-28, 756], [D(0), D("0.25")], [D(0), D("0.5"), D(1)]):
    points = []
    for i in range(81):
        z = D(i) * 12 / 80 - 6
        theta = D("1.5") * z
        p = g + (1 - g) / (1 + (d - theta).exp())
        points.append((theta, (-z*z/2).exp() * p**s * (1-p)**(1-s)))
    norm = sum(w for t, w in points)
    mean = sum(t*w for t, w in points) / norm
    sd = (sum((t-mean)**2*w for t, w in points) / norm).sqrt()
    print(d, g, s, f"{mean:.14f}", f"{sd:.14f}")
```
