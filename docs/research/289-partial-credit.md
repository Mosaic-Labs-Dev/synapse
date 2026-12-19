# What does a half mark tell us about ability?

[Research question #289](https://github.com/Mosaic-Labs-Dev/vanilla/issues/289) · [C69](../parameters.md#c69) · [Proposed ADR-0071](../decisions/0071-ability-update-moment-matching.md)

**Keep one update per marked part as a baseline for [#165](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165).**
This uses the earned share and gives the same update if a rubric writer
changes only the units. Treat the strength of
that update and its uncertainty as **team judgement, unverified**.
[Decision review #319](https://github.com/Mosaic-Labs-Dev/vanilla/issues/319)
covers the proposal. There is no measured advantage here over ignoring partial
scores or fitting a distribution for them.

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
Dividing by this sum would change the update. Normalising the **grid over
ability** leaves the distribution of scores unspecified. For fractional scores
the rule is a quasi-likelihood.

For free text let `x = discrimination × (ability − difficulty)`, so that
`p = logistic(x)`. The log factor is `s x − log(1 + exp(x))`. Its derivative
in x is `s − p`. Half credit pushes up locally when p is below half and down
when it is above. The negative second derivative is `p(1−p)` **for every s**.
Equal local curvature does not force identical posterior widths. These
derivatives assume no guessing floor.

This also exposes a risk for [ADR-0010](../decisions/0010-student-model-irt.md).
The expected derivative vanishes at `p = E[s]`. If “correct” means full
credit, then `E[s] = P(s=1) + E[s × indicator(0<s<1)]`. These targets differ
whenever partial marks occur. Treating the mean share as the chance of full
credit could overpredict success. The [selector](../../packages/core/src/selector/score.ts)
also samples from the stored width. Test both targets before interpreting
either a predicted chance or the size of an update.

## What would justify a different likelihood?

- **Count independent marks.** For m independent trials with the same success
  probability conditional on ability, an integer k out of m has probability
  `choose(m,k) p^k (1−p)^(m−k)`. Dropping the constant in ability leaves
  C69 raised to m for `s=k/m`. This multiplies the log evidence by m even if
  the rubric author merely changed points to tenths. A shared method error
  can also lose several marks at once. Require evidence about the trials.
- **Model ordered categories.** The partial credit model (PCM) sets the log
  odds of category k versus k−1 to `ability − step_k` with unit slope.
  With equal steps and `x = ability − step`, probabilities are proportional
  to `exp(k x)`. Binomial weights are proportional to
  `choose(m,k) exp(k x)`. At m = 2 and x = 0 the PCM gives equal thirds
  and the binomial gives ¼, ½, ¼. **The normalisers differ**, so dropping
  a constant for one observed k cannot turn one likelihood into the other.
  Matching binomial odds requires adding `log((m−k+1)/k)` to the adjacent
  log odds, since that is the log ratio of successive coefficients.
  A graded response model instead subtracts successive cumulative
  probabilities at ordered thresholds. Both need known categories. Shared
  steps could reduce fitting costs but impose common category behaviour
  across generated questions. See Bürkner and the mirt comparison below.
- **Model a continuous share.** Beta IRT can model interior scores with
  varying precision. Exact zeros and ones require explicit treatment,
  such as separate probability masses (Zopluoglu and Lockwood). A rubric
  allowing only a few fractions calls for categories or integration over
  documented rounding intervals. The rubric schema has no dedicated fields
  for intervals, thresholds or precision.
- **Keep confidence separate.** Half credit with a certain marker and full
  credit with an uncertain marker record different things. Substituting
  confidence for s or multiplying s by confidence can turn uncertainty into
  apparent failure. Keep [C29](../parameters.md#c29) unset pending
  [#255](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255). Even if a
  marker predicts its own errors well, a proposed update weight still needs
  a test on later responses.

## Matched check on uncertainty

The [reference test](../../packages/core/test/irt.test.ts) changes the prior mean
and question difficulty between the correct and partial examples. Hold them both
at zero, with starting standard deviation (SD) 1.5, discrimination 1 and a
free-text guessing floor of 0 as in that test. On [d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5efaceaa92d3dd15c31279a437fa4e7e73e6),
core gives SD 1.2718 after either binary outcome, 1.2564 after 0.6 and 1.2557
after a half. A half leaves the mean at zero by symmetry yet narrows the estimate.

Suppose a two-mark part earns one mark. In each hypothetical observation model
below, symmetry again gives mean zero. Integrating the squared error of that
estimate conditional on the half mark gives these root mean squared errors in
logits. These are mathematical checks with an assumed normal prior. No student
answers were measured.

| Weight for a half mark | Conditional error or reported SD | Chance of one right in two later probes |
| --- | ---: | ---: |
| C69, `√(p(1−p))` | 1.2557 (reported SD) | 0.3830 |
| Two independent equal-probability marks, `2p(1−p)` | 1.0888 | 0.4034 |
| PCM with equal steps, `p(1−p)/(1−p(1−p))` | 1.0441 | 0.4095 |
| Marker always awards half, independent of ability | 1.5000 | 0.3535 |

Thus C69 can overstate the remaining uncertainty for informative marks or
understate it for uninformative ones. Agreement with the grid only checks the
arithmetic. Calibration on real marks remains **unverified**.

Why test pairs? Every row predicts ½ on a single later binary probe at this
difficulty. Suppose two new such probes are independent given the same
unchanged ability. The probability of one right and one wrong is the average
of `2p(1−p)` over the reweighted grid. It varies across rows. Replacing the
C69 grid with the stored normal approximation gives 0.3818 in place of 0.3830.
The pair can reveal a difference hidden by single-answer accuracy.

Run from the repository root with Node 24. The independent integration follows
the reference test's 200,001 points over ±10 SD. The four factors follow table
order. The last line repeats the calculation for the stored normal approximation.

```sh
node --import tsx --input-type=module <<'JS'
import { updateAbilityWith } from "./packages/core/src/model/irt.ts"
const prior = { mean: 0, uncertainty: 1.5 }
const q = { difficulty: 0, discrimination: 1, guessing: 0 }
for (const s of [0, 0.5, 0.6, 1]) console.log(s, updateAbilityWith(prior, q, s))
function integrate(sd, factor) {
  let mass = 0, second = 0, split = 0
  for (let i = -100000; i <= 100000; ++i) {
    const z = i / 10000, theta = sd * z, p = 1 / (1 + Math.exp(-theta))
    const w = Math.exp(-z * z / 2) * factor(p)
    mass += w
    second += w * theta * theta
    split += w * 2 * p * (1 - p)
  }
  return [Math.sqrt(second / mass), split / mass]
}
for (const factor of [
  p => Math.sqrt(p * (1 - p)),
  p => 2 * p * (1 - p),
  p => p * (1 - p) / (1 - p * (1 - p)),
  p => 1
]) console.log(integrate(prior.uncertainty, factor))
console.log(integrate(updateAbilityWith(prior, q, 0.5).uncertainty, p => 1))
JS
```

## A test on later answers

The [simulator](../../packages/sim/src/simulate.ts) currently generates binary
outcomes. Simulating partial marks under a chosen model can test its arithmetic
and sensitivity to misspecification. It cannot establish how real marks arise.
Core implements C69 directly. It reads the starting width (B1) and slope
(C13) from [tunables.yaml](../../packages/core/tunables.yaml). The following is a proposed
evaluation, with no change to integration in #165.

1. **Replay one learner locally** under [ADR-0006](../decisions/0006-per-student-data-only.md).
   Use earlier sessions for fitting and selection, then predict later attempts
   in order before seeing any mark from that answer. Keep all parts of one
   attempt together. Report the number eligible, number partial, exclusions
   and repeat coverage by item. Missing marks stay missing. Preserve unknown
   [assistance](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244).
2. **Compare on the same follow-ups.** For each partial mark, score the
   next unaided attempt on that item with a new stem. Compare C69 with
   skipping the partial update, holding everything else fixed, including
   prior, difficulty, elapsed time, forgetting and learning rules. Compare
   count, ordered or continuous alternatives only where the rubric and
   earlier data support them. Report those subsets separately. A later
   experiment could fit a multiplier on the entire log factor using earlier
   sessions and test it on untouched sessions. Keep the baseline if support
   is sparse or fits unstable.
3. **Measure prediction.** For genuinely binary follow-ups use the
   uncertainty-averaged forecast and Brier score `(forecast − outcome)²`.
   Under squared error the optimal point forecast is the conditional mean,
   since expected loss equals variance plus squared distance to that mean.
   For graded follow-ups report squared error against share and separately
   Brier score against the full-credit indicator. Label which target each
   model forecasts. Applying the same p to both is a diagnostic. Report
   observed versus predicted outcomes by mark weight, confidence, delay and
   format. Compare paired differences with uncertainty allowing for repeated
   items and sessions. Audit against independent human marks where possible.
4. **Measure spread.** On matched pairs of later binary probes predict
   disagreement before either answer, integrating
   `p₁(1−p₂) + p₂(1−p₁)` over the stored ability distribution. Compare
   observed and predicted disagreement by reported SD. Also compare
   predictive interval coverage and width for totals over blocks of probes
   under explicit response and transition models. Learning, shared errors,
   selection and forgetting can mimic miscalibration. If stable conditions
   or sufficient repeats are unavailable, report that limit. Latent ability
   itself is unobserved, so predictive checks alone cannot certify its SD.

There is no adoption threshold here. Any change reaching selection also
needs the [exam-mark comparison](../decisions/0055-simulate-before-shipping-selection-rules.md).
No new [FSRS grade](166-fsrs-grades.md) follows from partial credit.

## Evidence and access limits

Read the linked open materials on **2026-12-16**. Ratings concern the stated
use. No source here directly tests C69 on this learner's later generated
questions. Only the checks above were rerun. Where absent from the material
read, ages, conflicts and reproducibility of published estimates are unknown.
DOIs identify publications. Access is specified separately.

### Fractional and ordered models

- **Robert Kubinec (2023).** [Ordered Beta Regression: A Parsimonious, Well-Fitting Model for Continuous Data with Lower and Upper Bounds](https://doi.org/10.1017/pan.2022.20).
  *Political Analysis* 31(4), 519–536. Peer-reviewed. The [accepted manuscript](https://github.com/saudiwin/ordbetareg/blob/348a22a51d63563b721dcdcf356b0892c884ace3/kubinec_ord_betareg_accepted.Rmd#L239-L266)
  and [Stan implementation](https://github.com/saudiwin/ordbetareg/blob/348a22a51d63563b721dcdcf356b0892c884ace3/frac_logit.stan#L23-L32) compare a Bayesian version of the
  same fractional log factor with an ordered beta model. The author reports
  lower interval coverage for fractional logit on marginal effects. The
  simulation drew 10,000 configurations with 100–4,000 observations and
  excluded sparse cases. Data came from the proposed alternative itself.
  Code is available, and the author declares no conflicts. **Moderate**
  reason to check coverage separately, **weak** for direction of error here.
- **Paul-Christian Bürkner (2021).** [Bayesian Item Response Modeling in R with brms and Stan](https://doi.org/10.18637/jss.v100.i05).
  *Journal of Statistical Software* 100(5), 1–54. Peer-reviewed methods
  survey and worked examples. The [author's manuscript with code](https://github.com/paul-buerkner/Bayesian-IRT-paper/blob/17bbd19e09a1d64a320c319809d8a88b1e711517/Bayesian-IRT.Rmd#L218-L266)
  gives the cumulative, adjacent-category and beta models. In a [verbal
  aggression example](https://github.com/paul-buerkner/Bayesian-IRT-paper/blob/17bbd19e09a1d64a320c319809d8a88b1e711517/Bayesian-IRT.Rmd#L2086-L2102) with 316 respondents and 24 items,
  preserving the middle response improved estimated precision particularly
  at higher trait levels. The author develops the package. **Moderate**
  support for keeping categories distinct, **weak** for predicting learning.
- **Phil Chalmers and mirt contributors (2026).** [Tutorial 2, Models for polytomous items](https://github.com/philchalmers/mirt/blob/13aa65ca2a1553d6376b2a219bd43b5cdca6d15a/vignettes/articles/tutorial-02-polytomous.Rmd),
  *mirt* 1.49 vignette, December 12. Reproducible software example with
  code and output, no independent review verified. On four British survey
  items from 1992 with 392 respondents, the graded model beat generalised
  PCM on AIC and BIC but a global test rejected exact fit. One category
  had five responses and an imprecise threshold. **Weak** transfer from
  attitudes to exams. Useful warning on sparse categories. The tutorial
  bibliography traces the graded and partial credit models to Samejima
  (1969) and Masters (1982). Neither original was checked directly.

### Continuous and graded responses in education

- **Cengiz Zopluoglu and J. R. Lockwood (2024).** [A Comparative Study of Item Response Theory Models for Mixed Discrete-Continuous Responses](https://doi.org/10.3390/jintelligence12030026).
  *Journal of Intelligence* 12(3), 26. Peer-reviewed article, assessed via
  the [author's tutorial](https://github.com/czopluoglu/Duolingo_paper/blob/93b5477436ad7f92af3634358062cda81fb9ded7/docs/index.Rmd#L63-L100) and [Stan code](https://github.com/czopluoglu/Duolingo_paper/blob/93b5477436ad7f92af3634358062cda81fb9ded7/script/beta_irt/beta.stan#L50-L74).
  The tutorial describes 222,568 test takers and 2,738 dictation items.
  The released example simulates 1,000 people and 50 items, with separate
  zero and one masses and a beta interior. Duolingo funded the project.
  **Moderate** for a workable endpoint model. The shared item bank and
  auxiliary scores differ from one learner's history. No comparative
  performance claim inferred from the tutorial.
- **Fei Liu, Chenyang Bu, Haotian Zhang, Le Wu, Kui Yu and Xuegang Hu (2024).**
  [FDKT: Towards an Interpretable Deep Knowledge Tracing via Fuzzy Reasoning](https://doi.org/10.1145/3656167).
  *ACM Transactions on Information Systems* 42(5), peer-reviewed.
  [Authors' summary](https://github.com/DMiC-Lab-HFUT/FDKT/blob/37d03774371c4abc866e2bacc4f86e2d70f2e7a7/README.md) and [prediction code](https://github.com/DMiC-Lab-HFUT/FDKT/blob/37d03774371c4abc866e2bacc4f86e2d70f2e7a7/model/fdkt.py#L216-L247)
  only. The authors report improved performance in a comparison using
  four datasets. They represent continuous scores with fuzzy sets. Code evaluates later scores
  with RMSE and MAE. Sample sizes and the contribution of partial scores
  alone remain **unverified**. **Weak** rationale for testing later scores,
  no evidence for an IRT likelihood or its SD.
- **Haotian Deng, Chris Farber, Jiyoon Lee and David Tang (2026).**
  [Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness](https://arxiv.org/abs/2601.08843).
  [Archived abstract](https://github.com/xiuguangli/DailyArxiv/blob/8b7087789c613256b2bf5c30a647f0fb0cfb9813/public/data/2026/01/2026-01-15_cs.LG.json#L1006-L1018) only, preprint, peer review
  unverified. Reports weaker expert alignment as rubric granularity increased
  for Qwen 2.5-72B on SciEntsBank and higher accuracy among retained cases
  after deferral. Sample and replication materials unverified. **Weak**
  support for recording confidence and deferral coverage separately. This
  cannot set a weight for a single marker.

### Checking later forecasts

- **Paul-Christian Bürkner, Jonah Gabry and Aki Vehtari (2020).**
  [Approximate leave-future-out cross-validation for Bayesian time series models](https://doi.org/10.1080/00949655.2020.1783262).
  *Journal of Statistical Computation and Simulation* 90(14), 2499–2523.
  Peer-reviewed. In [simulations with code](https://github.com/paul-buerkner/LFO-CV-paper/blob/4be8bb5abaa62fd1170fcabcd21881179e957c0d/LFO-CV.Rmd#L679-L702), 100 runs of
  200 observations, leave-one-out overstated one-step predictive performance
  in the non-constant models. Finnish research and foundation support.
  **Moderate** for testing forward in time. Their time series do not model
  adaptive question selection.

### Leads without primary access

- **Leslie E. Papke and Jeffrey M. Wooldridge (1996).** Econometric methods
  for fractional response variables with an application to 401(k) plan
  participation rates. *Journal of Applied Econometrics* 11(6), 619–632.
  [Bibliography](https://github.com/saudiwin/ordbetareg/blob/348a22a51d63563b721dcdcf356b0892c884ace3/BibTexDatabase.bib#L14366-L14375) and [Kubinec's account](https://github.com/saudiwin/ordbetareg/blob/348a22a51d63563b721dcdcf356b0892c884ace3/kubinec_ord_betareg_accepted.Rmd#L100)
  only. The cited fractional logit method concerns participation shares.
  Sample and replication unverified. **None** for ability calibration.
- **Yutao Wang and Neil Heffernan (2013).** [Extending Knowledge Tracing to Allow Partial Credit: Using Continuous versus Binary Nodes](https://doi.org/10.1007/978-3-642-39112-5_19).
  *Artificial Intelligence in Education*, LNCS 7926, 181–188.
  [Citation](https://github.com/ann1ejohansson/irtree/blob/a84951a90f325f120139514081a50c8fd556a87a/BJET-26/bib.bib#L785-L797) and [unreviewed abstract excerpt](https://github.com/Learning-Design-Alliance/learning-wiki/blob/2b58d73b04a73471e054372fe1113d8c29658a28/claims/ktpc-outperforms-okt.md#L35-L43)
  only. The excerpt reports an advantage over original knowledge tracing.
  The score definition, sample, split, metric and magnitude remain
  **unverified**. **None** for choosing between the likelihoods here.
