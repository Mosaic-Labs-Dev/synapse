# When can earlier answers improve a difficulty forecast?

[Question #246](https://github.com/Mosaic-Labs-Dev/vanilla/issues/246) · [C4](../parameters.md#c4) · [Proposed ADR-0079](../decisions/0079-evaluate-question-difficulty.md)

**Keep C4 unchanged.** Even with 256 earlier answers and 256 later ones, a fitted offset beat an already correct free-text forecast by chance in 1,302 of 4,096 simulated histories. With identical earlier answers, the same adjustment helped when the error persisted and hurt when ability changed. A minimum answer count alone cannot resolve either problem.

## What the test isolates

[The selector](../../packages/core/src/selector/score.ts) uses the difficulty of a typical exam question on the item. Leave that reference fixed. Test only the forecast for a [specific generated question](../../packages/core/src/queue/types.ts) after its stem and options are known. Keep [the same pre-answer ability](../../packages/core/src/model/irt.ts) for every method and fit within [one learner](../decisions/0006-per-student-data-only.md), course, generator version and format. No learner records, prompts or model calls enter this test.

From the repository root with dependencies installed, run on Node 24.

```sh
node --import tsx --conditions=development packages/sim/test/difficulty-history.ts > difficulty.tsv
```

The [diagnostic](../../packages/sim/test/difficulty-history.ts) prints a header and 240 rows. Start [one uniform generator](../../packages/sim/src/random.ts) with seed 246. Allocate 256 consecutive draws for fitting followed by 256 for testing in each of 4,096 replicates, without restarting the generator. Reuse the draws across cases and take prefixes within each phase. Cross 16 and 256 earlier answers with 16 and 256 later ones. These powers of two give balanced short and long histories even after duplication. The replicate count gives a worst-case Monte Carlo standard error of 1/128 for an unconditional binary frequency under independent sampling. Conditional fractions with fewer valid histories have less precision. None of these counts estimates a learner requirement.

Set the common ability mean and uncertainty to zero to isolate the observation equation in [`expectedChanceCorrect`](../../packages/core/src/model/irt.ts). With [C13](../parameters.md#c13) at 1 and [A1](../parameters.md#a1) floor g, each response is Bernoulli with probability g + (1 − g)/(1 + exp(b)). Alternate easier and harder ratings b = −ln(2) and +ln(2). These give exact raw probabilities (2/3, 1/3) for free text and (3/4, 1/2) for four options. The ratings and perturbations are **synthetic stress tests**. The odds above the guessing floor make the arithmetic checkable. No cited study supplies these errors on the learner’s logit scale.

Each session has a fresh question family. Sessions are independent in the generator. All later sessions use both bands in equal numbers, with no family shared across phases.

| Case | Generating process |
| --- | --- |
| null | Raw forecasts are correct. |
| shift | Increase true difficulty by ln(2), halving the logistic component's success odds. |
| spread | Double true difficulty relative to zero. Ordering is unchanged. |
| repeat | As in shift, but count the same outcome twice in every session. The independent session count halves. This tests the effect of counting repeated answers as fresh evidence. |
| drift | Same earlier outcomes as shift. Actual ability moves from −ln(2) to +ln(2) while the stored state stays at zero. The later gap reverses. |
| selected | As in shift, but fit only on the easier band. Any later forecast on the harder band extrapolates. |

### Fitting without arbitrary caps

Freeze every fit before the holdout. **Raw** keeps b. The **rate** predicts the earlier success fraction, excluding exact zero or one to avoid unbounded log loss. A **constant** difficulty per format can reproduce the rate only inside (g, 1). A free **slope plus offset** can reproduce both band rates exactly when both are interior and both bands appear, since two logits determine a line. Record absent support as unidentified first. Otherwise a boundary optimum requires infinite coefficients. No smoothing or clipping hides these failures.

For the **offset** d alone, let x = exp(−d), a = exp(b), and h and n be hits and trials per band. The fitted probability is (x + ga)/(x + a). Differentiating the log likelihood in x gives

```text
Σ h/(x + ga) − Σ n/(x + a).
```

For these two ratings, max(ga) ≤ min(a). With any hits, the ratio of the first sum to the second decreases strictly because the numerator terms decay proportionally faster. Equality for every contributing term is impossible since a band with hits also has trials. The ratio tends to the overall hit fraction at infinity. All hits give an infinite optimum. With any failures there is one interior root only if the derivative is positive near zero. For g = 0 this requires some hits. For g = 1/4 check the sign at zero directly. Otherwise discard the fit. The script clears positive denominators and bisects to floating-point resolution. It checks the [one-in-five counterexample](155-question-difficulty.md) and a known interior solution. This proof depends on the two bands and the fixed point ability.

## What changed on later sessions

Loss is mean binary log loss in nats per answer. Gain is raw loss minus alternative loss on **the same later answers**, averaged over histories where that fit exists. The raw row includes all histories. Subtracting row means can give a different answer. The easy and hard gaps are mean forecast minus observed success by band. Averages can hide opposite errors.

For four-option questions with a persistent shift, 16 earlier and 256 later answers gave the following results. All missing fits here were boundary cases.

| Forecast | Valid / 4,096 | Loss | Paired gain | Easy gap | Hard gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Raw | 4,096 | 0.6966 | 0 | 0.125 | 0.099 |
| Constant | 3,977 | 0.7216 | −0.0251 | −0.105 | 0.119 |
| Rate | 4,096 | 0.7260 | −0.0294 | −0.113 | 0.111 |
| Offset | 4,031 | 0.6998 | −0.0033 | −0.006 | 0.015 |
| Slope plus offset | 2,659 | 0.7214 | −0.0250 | 0.000 | 0.094 |

Doubling up outcomes in repeat reduced valid slope fits to 1,456 of 4,096 at the same counts. In selected, every slope was unidentified even with 256 earlier answers. The offset can extrapolate only because its slope is fixed.

### Mistaken decisions

For each **fitted** forecast, replace the later observed rates with their known generating probabilities to compute its true expected gain on this question mix. A false win selects a forecast with nonpositive true gain. A miss rejects a truly positive gain. Treat differences within machine epsilon of zero as ties. Unavailable forecasts have no such comparison. Report them separately. The unguarded rule takes any observed gain above zero. The guarded rule requires the lower confidence bound to exceed zero. Zero serves only to diagnose errors.

Free-text results follow. False wins use valid histories without true gain as denominator. Misses use histories with true gain. A dash means no eligible histories. In the output, the denominators are `valid − positive` and `positive` respectively. Both decision columns use the same denominators.

| Case and fit | Earlier / later | Gain | False wins | Misses | Guarded false wins | Guarded misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Null, offset | 256 / 256 | −0.0020 | 1,302 / 4,096 | — | 0 | — |
| Shift, offset | 16 / 16 | 0.0182 | 202 / 1,081 | 911 / 3,011 | 0 | 3,010 |
| Shift, offset | 16 / 256 | 0.0164 | 87 / 1,081 | 195 / 3,011 | 0 | 2,385 |
| Shift, offset | 256 / 16 | 0.0504 | — | 1,131 / 4,096 | — | 4,096 |
| Shift, offset | 256 / 256 | 0.0493 | — | 52 / 4,096 | — | 3,636 |
| Drift, offset | 256 / 256 | −0.1592 | 0 / 4,096 | — | 0 | — |
| Spread, offset | 256 / 256 | −0.0015 | 1,288 / 4,096 | — | 1 | — |
| Spread, slope plus offset | 256 / 256 | 0.0394 | — | 109 / 4,096 | — | 3,997 |

With 16 earlier free-text answers under shift, four offsets were unbounded. Increasing the test history reduced mistakes without repairing a single fit. Increasing fitting history improved the average forecast but left substantial uncertainty with a short test. The guard can miss most real gains. It still made one false offset selection under spread with 256 earlier and 256 later answers.

## Uncertainty and a proposed decision rule

Condition on the earlier histories and the fixed later question mix. For each band the paired gain takes either log(p/q) or log((1 − p)/(1 − q)), where p is the fitted probability and q the raw one. Let R be the absolute difference between these values. With B independent, equally weighted sessions, half in each band, the two-sided Hoeffding radius is

```text
sqrt((R_easy² + R_hard²) × ln(2K/α) / (4B)).
```

To verify, the second derivative of the log moment-generating function is a variance under reweighting, at most R²/4 by measuring squared distance from the range midpoint. Integrating twice for a centred gain gives an upper bound t²R²/8 on its log moment at t. Independence adds the bounds. Applying Markov's inequality to the exponential and minimizing over t gives two-sided tail probability at most 2 exp(−2B²r²/ΣR²) for radius r. A union bound over K comparisons gives the expression above. Duplicate outcomes count once per session.

Here K = 4 alternatives × 2 fitting sizes × 2 test looks within a fixed format and scenario. Overlap between looks is allowed. This gives no simultaneous claim across scenarios or formats. The illustrative two-sided 95% level follows [C72](../parameters.md#c72) only for comparison. Its simulator verdict uses a different statistic. The output's `outside` counts intervals missing the true gain among valid fits. The largest observed miss fraction per row was 2/4,055 (four-option repeat, slope plus offset, 256 / 256). This conservative coverage under the generator gives no guarantee under adaptive selection.

**Proposal for [#223](https://github.com/Mosaic-Labs-Dev/vanilla/issues/223), pending review.**

1. Follow the [earlier protocol](155-question-difficulty.md#proposed-comparison) on first unaided, directly marked answers. Record missing ratings, prior exposure, delay, generator changes and exclusions. Group linked sessions and question families into whole blocks before splitting. If independence across test blocks, stable conditions or support for each intended rating range cannot be defended, retain C4.
2. Before testing, specify candidate contrasts, formats, fitting windows, looks, total error budget and a worthwhile gain Δ. Derive Δ from the smallest forecast improvement that changes study decisions enough to improve exam marks at matched time, including time costs. Validate that link separately under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). Require agreed tolerances for calibration, invalid fits, false selections and missed gains. Simulate plausible block sizes and dependence to find fitting and testing counts that meet those tolerances.
3. For independent blocks, use each block's mean paired gain and its attainable range. For equal block weights use the general bound above with ΣR² over blocks. Include all planned contrasts and looks in K, including comparisons against the simpler forecasts. Advance a candidate for review only if its lower bound beats Δ against raw, it clears the prespecified simpler comparisons and calibration checks, and the separate deployment simulation supports it. Unplanned retries require fresh validation.

**Still missing** are the error scale on generated questions, realistic learner histories and dependence, acceptable error rates and a verified mapping from forecast gain to useful exam outcomes. This experiment omits changing posterior uncertainty, recall, focus, marking errors and selector feedback. It cannot supply a practical threshold, a minimum history or a deployment verdict.

## Evidence and limits on transfer

Reviewed on 2026-12-16 through [the #155 source audit](155-question-difficulty.md#how-closely-do-estimates-agree-with-other-evidence). That audit checked the open abstracts. Full methods, exact learner ages and counts, conflicts and independent replications remain unverified. These item-bank results concern differences between questions. None establishes a history length for adapting forecasts within a learner.

- **Thiago Brant, Julien Kühn & Jun Pang (2026). [Estimating Exam Item Difficulty with LLMs: A Benchmark on Brazil's ENEM Corpus](https://arxiv.org/abs/2602.06631v1).** arXiv preprint, peer review unverified. Ten models rated 1,031 Brazilian exam questions against official IRT parameters. The strongest models achieved moderate rank agreement, with systematic underestimation and worse results on multimodal items. **Moderate** motivation for testing a shift and separating diagram questions, **weak** for a shift size on generated material.
- **Pooya Razavi & Sonya Powers (2025). [Estimating Item Difficulty Using Large Language Models and Tree-Based Machine Learning Algorithms](https://arxiv.org/abs/2504.08804v2).** arXiv preprint, peer review unverified. Across 5,170 K–5 reading and mathematics items, direct estimates varied by grade. Trained tree models using extracted features reached correlations up to 0.87 and lower error than direct ratings. **Moderate** evidence for testing richer features with labelled banks, **weak** for direct ratings. A strong correlation is compatible with the wrong spread, as the spread case illustrates.
- **Ming Li, Han Chen, Yunze Xiao, Jian Chen, Hong Jiao & Tianyi Zhou (2026). [Can LLMs Estimate Student Struggles? Human-AI Difficulty Alignment with Proficiency Simulation for Item Difficulty Prediction](https://doi.org/10.18653/v1/2026.findings-acl.1270).** Peer-reviewed *Findings of ACL*, 25414–25441. The [open artifacts](https://github.com/MingLiiii/Difficulty_Alignment/tree/b4866e66a644a0dfe2ca6454a0a02cdc837b2934) describe 21 models across four tasks. Larger models and proficiency prompts gave inconsistent improvements. [The audit](155-question-difficulty.md#independent-artifact-check) found many tied ratings in Cambridge and USMLE responses. The files checked lacked the reference scores needed to reproduce human agreement. **Moderate** reason to check support before fitting a slope, **weak** for the prevalence of ties here.
- **Project sensitivity study [#287](287-discrimination.md#sensitivity-results), 2026-12-16.** In one 32,768-seed two-item experiment a steeper discrimination coefficient improved simulated exam marks while worsening the probe Brier score. C13 controls discrimination, while this diagnostic varies the mapping from ratings to difficulty. **Strong** counterexample to assuming forecast gains and exam gains always move together in simulation, **weak** transfer to a course. Both simulations are internal and lack independent replication.
