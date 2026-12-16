# Difficulty noise in simulator run 002

**2026-12-16 · Clarification of the “Noise in difficulty estimates” row in [run 002](simulator-run-002.md#what-changed-from-run-001).**

**Run 002 converted a rank association into a noise level by treating it as Pearson correlation.** Keep [SD 1.17](../../packages/sim/src/students.ts) for reproducibility. It is a scenario assumption ([C41](../parameters.md#c41), team judgement, unverified).

## Where 1.17 came from

[The original implementation](https://github.com/Mosaic-Labs-Dev/vanilla/blob/3e089f9/packages/sim/src/students.ts#L65-L70) started with a correlation of about 0.65 attributed to Kolesnikova et al. It computed `sqrt(1 / 0.65² − 1)` = 1.1691, rounded to 1.17. This formula requires **Pearson** correlation in an independent additive error model.

The paper compares estimates using **Spearman** ranks. The [full-text review of this change](https://github.com/Mosaic-Labs-Dev/vanilla/pull/231#pullrequestreview-6363497566) reports mean Spearman correlations of 0.673, 0.633 and 0.665 by model in [Table 2](https://arxiv.org/pdf/2605.18562v1). Their arithmetic mean is 0.657, consistent with the rough figure in the code. The exact rounding or aggregation used in run 002 is undocumented. The review gives a range of 0.486 to 0.732 by configuration in Table 3. The [related review of the study](https://github.com/Mosaic-Labs-Dev/vanilla/pull/221#pullrequestreview-6363509588) identifies section 5 as explicitly excluding absolute differences from response-based estimates.

Even assuming the simulator’s bivariate normal model, taking Spearman 0.65 literally gives Pearson `2 sin(π × 0.65 / 6)` ≈ 0.6676 and noise SD ≈ **1.12**. This illustrates the metric mismatch. Neither conversion measures bias or error in logits for the course map. Adding the same bias to every estimate preserves rank while shifting every predicted difficulty.

## What the simulator implies

[The simulator](../../packages/sim/src/experiment.ts) draws a hidden difficulty X with mean zero and variance one for each map item. It gives the selector Y = X + E, adding independent, zero-mean noise with standard deviation s. All simulated students share those item estimates. This design cannot measure how much the difficulty of [generated questions](../parameters.md#c4) varies within an item.

The covariance of X and Y is one and the variance of Y is 1 + s², so their Pearson correlation is 1/√(1 + s²). The simulator draws both X and E from normal distributions. For this Gaussian pair, the population Spearman rank correlation is (6/π) asin(Pearson/2).

| Scenario | Noise SD | Population Pearson | Population Spearman |
| --- | --- | --- | --- |
| `run-001` | 0.5 | 0.8944 | 0.8855 |
| `evidence` | 1.17 | 0.6497 | 0.6319 |

The [question difficulty audit](https://github.com/Mosaic-Labs-Dev/vanilla/blob/56896d13c8bdc61938dc9d9343a8e4a64f001a16/docs/research/155-question-difficulty.md#simulator-audit) calculates the 1.17 case. Reproduce both settings and the inverse calculation with Node.js.

```sh
node -e 'for (const s of [0.5, 1.17]) {
  const r = 1 / Math.sqrt(1 + s ** 2)
  console.log(s, r.toFixed(4), (6 / Math.PI * Math.asin(r / 2)).toFixed(4))
}
const p = 2 * Math.sin(Math.PI * 0.65 / 6)
console.log(p, Math.sqrt(1 / p ** 2 - 1))'
```

These are population values. A finite course can give different sample correlations.

## What the comparison can tell us

Across the 18 cells in [the reported comparison](simulator-run-002.md#results), [Thompson sampling](../decisions/0053-pick-by-sampling-uncertainty.md) went from zero wins and four losses to ten wins and zero losses. The runs also differed in lesson effects, learning steps, feedback, answer times, fatigue and session endings. The comparison cannot isolate the effect of difficulty noise. The result remains provisional under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md).

[Issue #73](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73) tracks evidence for the simulated world. Calibrating this setting would require paired reference and estimated difficulties on a common scale for comparable items. [Issue #115](https://github.com/Mosaic-Labs-Dev/vanilla/issues/115) tracks further simulation work.

## Reproducibility check

Compared [the baseline](https://github.com/Mosaic-Labs-Dev/vanilla/tree/5e0318fd246eb2dadae4b4ab73acb3be312b780e) with the comments-only simulator changes in [PR #231](https://github.com/Mosaic-Labs-Dev/vanilla/pull/231) using Node.js 24.22.3. The [synthetic test course](../../packages/sim/test/sim.test.ts) lets us check determinism without the original course files.

Use the `MAP` and `PAPERS` strings as the CLI inputs. Run each world separately with `--seed 3 --students 2 --days 4`, all models and policies, and a fresh output file per run. Each pair of 108-row JSONL files matched byte for byte. This checks that the clarification preserves seeded behaviour on the fixture. The original course experiment was not rerun.

## Sources checked on 2026-12-16

- Diana Kolesnikova, Kirill Fedyanin, Abe D. Hofman, Matthieu J. S. Brinkhuis & Maria Bolsinova (2026). [Estimating Item Difficulty with Large Language Models as Experts](https://arxiv.org/abs/2605.18562v1). arXiv preprint. The abstract was checked directly. The table values and section 5 above come from the linked review reports. Three models rated items from six primary-school mathematics domains. The authors varied judgement format, decision method and prompting, and reported moderate to strong Spearman correlations with empirical difficulty. **Moderate evidence for ranking in similar domains, weak for transfer to this simulator.** The full text was inaccessible during this audit. Item and pupil counts, sampling details, reproducibility, peer review and conflicts of interest have not been independently verified here.
- Marius Hofert, Ivan Kojadinovic, Martin Maechler & Jun Yan (2026). [Multivariate Dependence with Copulas, R package copula 1.1-7](https://github.com/cran/copula/blob/d0ddd79049170bad2dfd243f86bb483e91c3108f/R/normalCopula.R#L131-L136). **Strong technical check** of the Gaussian conversion. The pinned implementation makes the formula reproducible. It has no learner sample and cannot establish the distribution of real errors. Independent review and conflicts of interest remain unverified.
