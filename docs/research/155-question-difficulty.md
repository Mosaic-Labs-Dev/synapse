# Estimating the difficulty of generated questions

[Question #155](https://github.com/Mosaic-Labs-Dev/vanilla/issues/155) · [Parameter C4](../parameters.md#c4) · [Question generation](https://github.com/Mosaic-Labs-Dev/vanilla/issues/79)

**Keep the LLM's initial estimate and check its predictions on later answers.** The evidence supports testing whether a model can order questions by difficulty. It gives little reason to trust raw estimates in logits for a new course.

## Two different estimates

- **Before generation**, [the selector](../../packages/core/src/selector/score.ts) needs the difficulty of a typical exam question on a map item. This affects both the chance of success and the [time estimate](../decisions/0058-expected-time-per-question.md). Reference it to exam format and the assessed skill. One unusually difficult practice question should leave this reference intact.
- **After generation**, [the queue](../../packages/core/src/queue/types.ts) holds the difficulty of the actual question, including its wording, format and options. [C4](../parameters.md#c4) permits an LLM estimate. The [IRT code](../../packages/core/src/model/irt.ts) rejects a missing estimate. Preserve missingness and obtain an estimate before scoring. The zero in [A9](../parameters.md#a9) initializes ability.

## Simulator audit

[Run 002](../evidence/simulator-run-002.md) cites Kolesnikova et al. for noise in estimated difficulty. [The setting](../../packages/sim/src/students.ts) is 1.17. [The experiment](../../packages/sim/src/experiment.ts) draws one true difficulty per map item, then adds independent normal error to form a noisy estimate. This tests uncertainty in a course map. It cannot measure variation among questions generated on the same item.

Let X have variance 1 and let Y = X + E with independent error of standard deviation s. Covariance is 1, so Pearson correlation is 1/√(1 + s²). The simulator assumes both draws are normal. In this case the population Spearman rank correlation is (6/π) asin(Pearson/2), as implemented by Hofert et al. below.

```sh
node --input-type=module <<'JS'
import { EVIDENCE } from "./packages/sim/dist/students.js";
const r = 1 / Math.sqrt(1 + EVIDENCE.difficultyNoise ** 2);
console.log(r.toFixed(4), (6 / Math.PI * Math.asin(r / 2)).toFixed(4));
JS
```

Run after `npm run build` on [7b2efad](https://github.com/Mosaic-Labs-Dev/vanilla/tree/7b2efad). The implied correlations are **0.6497 Pearson and 0.6319 Spearman**. They describe the population under the simulation assumptions. A finite course can give different results. Even a verified rank correlation could not identify a logit error scale by itself. Shifting every estimate by the same amount preserves order while changing predicted success. Keep 1.17 labelled as an **unverified scenario** pending direct evidence on the same scale. The full paper's numerical results and any supplementary analyses are unverified here.

## Sources and limits

Accessed 2026-12-16. Ratings refer to the specific use stated.

- **Diana Kolesnikova, Kirill Fedyanin, Abe D. Hofman, Matthieu J. S. Brinkhuis & Maria Bolsinova (2026). [Estimating Item Difficulty with Large Language Models as Experts](https://arxiv.org/abs/2605.18562v1).** arXiv preprint, abstract only. Three models in six primary-school mathematics domains, crossing absolute versus pairwise judgements, hard decisions versus token probabilities and zero-shot versus few-shot prompting. The authors report moderate to strong Spearman correlations with empirical difficulty. Pairwise judgements performed better without refinements. Absolute judgements also aligned better with examples and token probabilities. **Moderate for testing ranking within similar domains, weak for transfer.** The abstract gives no numerical 0.65 target. Item counts, learner counts, reproducibility, conflicts and peer review remain unverified.
- **Marius Hofert, Ivan Kojadinovic, Martin Maechler & Jun Yan (2026). [Multivariate Dependence with Copulas, R package copula 1.1-7](https://github.com/cran/copula/blob/d0ddd79049170bad2dfd243f86bb483e91c3108f/R/normalCopula.R#L131-L136).** Technical source. The pinned implementation exposes both directions of the Gaussian rank conversion. **Strong for checking the formula** on continuous Gaussian draws. No learner sample or evidence that these assumptions hold on generated questions. Author-maintained software, independent review and conflicts unverified.
