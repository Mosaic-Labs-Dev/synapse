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
