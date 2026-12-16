# Difficulty noise in simulator run 002

**2026-12-16 · Clarification of the “Noise in difficulty estimates” row in [run 002](simulator-run-002.md#what-changed-from-run-001).**

The noise standard deviation of **[1.17 logits](../../packages/sim/src/students.ts) is a scenario assumption** ([C41](../parameters.md#c41), team judgement, unverified). The reported correlation of about 0.65 follows from that assumption. The cited abstract reports no numerical target or error on this scale. The original report, results and settings remain available for reproduction.

## What the simulator implies

[The simulator](../../packages/sim/src/experiment.ts) draws a hidden difficulty X with mean zero and variance one for each map item. It gives the selector Y = X + E, adding independent, zero-mean noise with standard deviation s. All simulated students share those item estimates. This design cannot measure how much the difficulty of [generated questions](../parameters.md#c4) varies within an item.

The covariance of X and Y is one and the variance of Y is 1 + s², so their Pearson correlation is 1/√(1 + s²). The simulator draws both X and E from normal distributions. For this Gaussian pair, the population Spearman rank correlation is (6/π) asin(Pearson/2).

| Scenario | Noise SD | Population Pearson | Population Spearman |
| --- | --- | --- | --- |
| `run-001` | 0.5 | 0.8944 | 0.8855 |
| `evidence` | 1.17 | 0.6497 | 0.6319 |

Reproduce the [calculation in the question difficulty audit](https://github.com/Mosaic-Labs-Dev/vanilla/blob/56896d13c8bdc61938dc9d9343a8e4a64f001a16/docs/research/155-question-difficulty.md#simulator-audit) for both settings with Node.js.

```sh
node -e 'for (const s of [0.5, 1.17]) {
  const r = 1 / Math.sqrt(1 + s ** 2)
  console.log(s, r.toFixed(4), (6 / Math.PI * Math.asin(r / 2)).toFixed(4))
}'
```

These are population values. A finite course can give different sample correlations. Adding the same bias to every estimate preserves rank while shifting every predicted difficulty. Rank agreement alone therefore cannot calibrate error in logits.

## What the comparison can tell us

Across the 18 cells in [the reported comparison](simulator-run-002.md#results), [Thompson sampling](../decisions/0053-pick-by-sampling-uncertainty.md) went from zero wins and four losses to ten wins and zero losses. The runs also differed in lesson effects, learning steps, feedback, answer times, fatigue and session endings. The comparison cannot isolate the effect of difficulty noise. The result remains provisional under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md).

[Issue #73](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73) tracks evidence for the simulated world. Calibrating this setting would require paired reference and estimated difficulties on a common scale for comparable items. [Issue #115](https://github.com/Mosaic-Labs-Dev/vanilla/issues/115) tracks further simulation work.

## Reproducibility check

Compared [the baseline](https://github.com/Mosaic-Labs-Dev/vanilla/tree/5e0318fd246eb2dadae4b4ab73acb3be312b780e) with the comments-only simulator changes in [PR #231](https://github.com/Mosaic-Labs-Dev/vanilla/pull/231) using Node.js 24.22.3. The [synthetic test course](../../packages/sim/test/sim.test.ts) lets us check determinism without the original course files.

Use the `MAP` and `PAPERS` strings as the CLI inputs. Run each world separately with `--seed 3 --students 2 --days 4`, all models and policies, and a fresh output file per run. Each pair of 108-row JSONL files matched byte for byte. This checks that the clarification preserves seeded behaviour on the fixture. The original course experiment was not rerun.

## Sources checked on 2026-12-16

- Diana Kolesnikova, Kirill Fedyanin, Abe D. Hofman, Matthieu J. S. Brinkhuis & Maria Bolsinova (2026). [Estimating Item Difficulty with Large Language Models as Experts](https://arxiv.org/abs/2605.18562v1). arXiv preprint, abstract only. Three models rated items from six primary-school mathematics domains. The authors varied judgement format, decision method and prompting, and reported moderate to strong Spearman correlations with empirical difficulty. **Moderate evidence for ranking in similar domains, weak for transfer to this simulator.** The abstract gives no numerical 0.65 target. Sample sizes, further analyses, reproducibility, peer review and conflicts of interest remain unverified.
- Marius Hofert, Ivan Kojadinovic, Martin Maechler & Jun Yan (2026). [Multivariate Dependence with Copulas, R package copula 1.1-7](https://github.com/cran/copula/blob/d0ddd79049170bad2dfd243f86bb483e91c3108f/R/normalCopula.R#L131-L136). **Strong technical check** of the Gaussian conversion. The pinned implementation makes the formula reproducible. It has no learner sample and cannot establish the distribution of real errors. Independent review and conflicts of interest remain unverified.
