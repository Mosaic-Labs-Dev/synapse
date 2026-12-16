# How wide should the prior be for an untested item?

[Research #286](https://github.com/Mosaic-Labs-Dev/vanilla/issues/286) · [Decision review #332](https://github.com/Mosaic-Labs-Dev/vanilla/issues/332) · 2026-12-16

**Keep [B1](../parameters.md#b1) = 1.5 logits as an unverified comparator** for the current per-item model at [A9](../parameters.md#a9) = 0 and [C13](../parameters.md#c13) = 1. Keep [C17](../parameters.md#c17) unset. The lowest simulated early prediction loss moved from the narrowest width tested (0.5) to the widest (3) across synthetic stress tests. The frequencies of these scenarios among learners are unknown ([#73](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73)). Choosing a new default by averaging them would give the experiment designer's choice of scenarios undue weight.

[ADR-0057](../decisions/0057-cold-start-average-wide-uncertainty.md) accepts a wide start. With the current width, one correct free response at difficulty zero takes the estimated mean from 0 to 0.795 and the SD to 1.272 in the [integration checks](../../packages/core/test/irt.test.ts). This illustrates responsiveness. Evidence for the numerical width in this setting remains **weak**.

## What the scale measures

The [model](../../packages/core/src/model/irt.ts) uses the slope times the ability–difficulty gap. Multiplying abilities, difficulties and prior SD by the same positive factor and dividing the slope by that factor preserves the response probabilities. Changing only the slope changes predictions. The [C13 proposal](https://github.com/Mosaic-Labs-Dev/vanilla/pull/315) also keeps 1 as the common comparator. Revisit both scales together if [#287](https://github.com/Mosaic-Labs-Dev/vanilla/issues/287) changes that choice.

Before [topic sharing](https://github.com/Mosaic-Labs-Dev/vanilla/issues/59), B1 has to cover errors in the starting level, topic and item together. In the [simulator](../../packages/sim/src/students.ts) those independent normal components have SDs 0.5, 0.5 and 0.8. Their combined variance is 1.14. A mean of −1 puts the root mean square distance from zero at √(1.14 + 1) ≈ 1.46. Agreement with 1.5 is partly built into the experiment.

If a topic and student level were known exactly, only the simulated item residual SD of 0.8 would remain. Real topic estimates have their own uncertainty. For independent errors, add the variance of that estimated level to the residual variance before taking a square root. With dependencies, include the covariance terms and check for duplicate evidence. Estimate residuals on a student's later direct answers after conditioning on the topic. No numerical B1 for [B2](../parameters.md#b2) follows yet. See [#306](https://github.com/Mosaic-Labs-Dev/vanilla/issues/306) and [ADR-0038](../decisions/0038-untested-items-stay-uncertain.md).

## Paired simulation without a refit

Run from the repository root with Node 24 and installed dependencies. The [sweep](../../packages/sim/src/sweep-uncertainty.ts), [response histories](../../packages/sim/src/initial-uncertainty.ts) and [diagnostics](../../packages/sim/src/placement.ts) are isolated from the existing exam simulation. The recorded run used Node 24.22.3 and [39a7661](https://github.com/Mosaic-Labs-Dev/vanilla/tree/39a7661db31dfe4b102e689998e839173844108f).

```sh
npx vitest run packages/sim/test/placement.test.ts packages/sim/test/initial-uncertainty.test.ts
npx tsx --conditions=development packages/sim/src/sweep-uncertainty.ts
```

- Each scenario uses 2,000 synthetic histories seeded by `mixSeed(286, i)`, i = 0…1999. Each has a fresh map of 15 equal-mark items interleaved across three topics. Four passes allow 60 answers, including a future window after each refit. All six widths see identical answers and selector random draws per history. These sample sizes and grids are experimental inputs only.
- Use the three ability components above, multiplying all SDs by the spread factor. Shift the overall mean by varying the student mean. Centre the grid on the simulator assumptions, halve and double spread, and compare no mean error with the default and twice its offset.
- As in [experiment.ts](../../packages/sim/src/experiment.ts), draw standard normal item difficulties. Hold each fixed across its repeats. The tutor sees either the true difficulty or that difficulty plus one independent normal error per item. The error SD 1.17 is the [unverified run 002 scenario](../evidence/simulator-run-002-difficulty.md). The underlying answers stay identical in the paired noise comparison.
- Draw binary free responses independently conditional on true item ability and difficulty, with slope 1 and guessing floor 0. Predict each answer using `expectedChanceCorrect` before `updateAbilityWith`. Average the negative natural log probability of the observed outcome over the first two passes (30 answers), then over histories. Lower loss is better. The first pass tests the prior and the second tests adaptation to one answer.
- This isolates belief updates. There is no teaching, learning, forgetting, prerequisite graph, imported context, partial credit or marking error. The histories fix the question order. Those simplifications preclude inferring exam gains or validating an adaptive diagnostic.

| Mean | Spread factor | Error SD | B1 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | Lowest at |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0.5 | 0 | 0.60597 | 0.60948 | 0.62101 | 0.63779 | 0.65668 | 0.67564 | 0.5 |
| 0 | 1 | 0 | 0.62068 | 0.61593 | 0.61935 | 0.62934 | 0.64270 | 0.65714 | 1 |
| 0 | 2 | 0 | 0.65335 | 0.63015 | 0.61552 | 0.61043 | 0.61150 | 0.61594 | 2 |
| −1 | 0.5 | 0 | 0.62546 | 0.61826 | 0.61929 | 0.62728 | 0.63901 | 0.65214 | 1 |
| −1 | 1 | 0 | 0.63391 | 0.62151 | 0.61743 | 0.62113 | 0.62934 | 0.63959 | 1.5 |
| −1 | 2 | 0 | 0.65858 | 0.63216 | 0.61435 | 0.60659 | 0.60549 | 0.60814 | 2.5 |
| −2 | 0.5 | 0 | 0.66935 | 0.63805 | 0.61550 | 0.60380 | 0.59949 | 0.59955 | 2.5 |
| −2 | 1 | 0 | 0.66951 | 0.63843 | 0.61611 | 0.60465 | 0.60056 | 0.60082 | 2.5 |
| −2 | 2 | 0 | 0.67631 | 0.64125 | 0.61503 | 0.60034 | 0.59363 | 0.59175 | 3 |
| −1 | 1 | 1.17 | 0.75127 | 0.70956 | 0.67904 | 0.66439 | 0.66053 | 0.66277 | 2.5 |

For mean −1 and spread factor 1, B1 = 2.5 changes loss versus 1.5 by **+0.01192** with known difficulties and **−0.01850** with noisy estimates. Paired Monte Carlo standard errors are 0.00066 and 0.00088 (sample SD of within-history differences divided by √2,000). A wider prior can absorb difficulty errors. That does not establish greater variation in underlying ability. Minima are descriptive grid results. Adjacent settings can be nearly tied and the range ends truncate the search.

## Placement length and the first study pick

Use [C6](../parameters.md#c6)'s 10–15 question window. On the disconnected map all untested items tie for largest uncertainty at the start. Probe them in course order. For each width, track total posterior variance divided by total initial variance. As a common benchmark take the fraction remaining if 10 of 15 items had each received one centred question under B1 = 1.5. Correct and incorrect answers have symmetric posteriors here. The fraction is 1 − (10/15) × (1 − (1.271825/1.5)²) ≈ 0.81260.

Count questions to the first crossing, with a minimum of 10 and cap of 15. Report non-crossings separately as censored. This measures how quickly the model's own variance contracts. A broad prior can contract proportionally faster while still predicting worse. The benchmark is a diagnostic device. [C16](../parameters.md#c16) remains unset and [#307](https://github.com/Mosaic-Labs-Dev/vanilla/issues/307) covers placement validation.

Independently, after exactly 10 answers call the [core selector](../../packages/core/src/selector/score.ts) once with the same draws across widths. Compare the chosen item to the item chosen with B1 = 1.5 under the same policy. Also switch sampling off to isolate how updating the means alone changes choices. Use the three-day horizon from [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md), full focus, unit speed, no memory and no previous lessons. The selector sees five untested items. These picks do not feed back into the history.

Mean −1, spread factor 1, known difficulties, 2,000 histories.

| B1 | Mean length, capped | Censored | Changed item, Thompson | Changed item, means | Thompson picked untested |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0.5 | 15.00 | 100% | 93.15% | 94.95% | 31.85% |
| 1 | 15.00 | 100% | 74.30% | 87.00% | 30.50% |
| 1.5 | 11.34 | 0% | 0% | 0% | 31.00% |
| 2 | 10.00 | 0% | 54.80% | 71.20% | 31.90% |
| 2.5 | 10.00 | 0% | 74.95% | 85.40% | 30.65% |
| 3 | 10.00 | 0% | 81.95% | 84.00% | 33.55% |

Changing widths often changes the winning item even without sampling. The share of untested picks under [Thompson sampling](../decisions/0053-pick-by-sampling-uncertainty.md) varies much less. Neither statistic measures which choice teaches more.

## Does a refit erase the starting choice?

As an experimental empirical Bayes approximation to [ADR-0011](../decisions/0011-uncertainty-tracking.md), fit once after two, three or four dozen answers. Within each history choose the width with the smallest cumulative prediction loss so far (first grid entry on ties). The product of these predictive probabilities approximates the marginal likelihood under the per-item model because [ADR-0071](../decisions/0071-ability-update-moment-matching.md) compresses each posterior to two moments. Use the winner's replayed state from that point on. Charge all earlier losses to the original width.

Mean loss over all 60 answers in the same scenario as the placement table.

| Starting B1 | No refit | After 24 | After 36 | After 48 |
| ---: | ---: | ---: | ---: | ---: |
| 0.5 | 0.62211 | 0.60675 | 0.60865 | 0.61430 |
| 1 | 0.59854 | 0.60266 | 0.59909 | 0.59821 |
| 1.5 | 0.59213 | 0.60126 | 0.59604 | 0.59355 |
| 2 | 0.59683 | 0.60242 | 0.59840 | 0.59720 |
| 2.5 | 0.60690 | 0.60508 | 0.60373 | 0.60510 |
| 3 | 0.61914 | 0.60841 | 0.61035 | 0.61478 |

The width matters less after an early refit by construction. Every start gets the same future forecasts on the fixed history once the fit takes effect. Yet starting at 1.5 and fitting after 24 raises loss by 0.00913 (paired SE 0.00055). At mean 0 and half spread, the same fit lowers loss from 0.62712 to 0.62233. A refit cannot recover earlier mistakes or undo the effect of different picks in a live session.

Across all ten scenarios, starting at 1.5 and fitting after 24 answers raises mean 60-answer loss in six and lowers it in four compared with keeping 1.5 fixed. This mixed result concerns the estimator and its timing ([#332](https://github.com/Mosaic-Labs-Dev/vanilla/issues/332)). [ADR-0057](../decisions/0057-cold-start-average-wide-uncertainty.md) still calls for an empirical Bayes refit to the student's own spread once they have enough answers. The experiment leaves [C17](../parameters.md#c17) unset.

Do not use the raw spread of posterior means alone. Even in a correctly specified model, the variance of a latent ability equals the variance of posterior means **plus** the average posterior variance. With one centred binary response per item, the marginal success probability is 1/2 for every symmetric width. Those responses alone cannot distinguish the widths. Variation in difficulty or repeated answers can help. Sparse repeats, learning and errors in difficulty remain confounders.

For a future test, keep the baseline frozen alongside candidate fits on each student's own history ([ADR-0006](../decisions/0006-per-student-data-only.md)). Use only earlier direct responses to estimate widths. Evaluate subsequent predictions separately for new and repeated items by format and difficulty, checking both loss and calibration. Where the data cannot distinguish widths, retain the baseline. Test any resulting selector changes at matched study time under ADR-0055 before adoption. No production refit or placement rule is introduced.

## Sources checked on 2026-12-16

- **Daniel C. Furr (2017). [Rasch and two-parameter logistic item response models with latent regression](https://github.com/stan-dev/example-models/blob/e5b7d9e2e9ecc375805c7e49e4a4d4c1882b5e3b/education/rasch_and_2pl/rasch_and_2pl.html#L535-L660).** Stan technical case study, [analysis code](https://github.com/stan-dev/example-models/blob/e5b7d9e2e9ecc375805c7e49e4a4d4c1882b5e3b/education/rasch_and_2pl/rasch_and_2pl.Rmd#L330-L411) and printed output checked. A systematic subset of 500 Australian and Japanese students from the First International Mathematics Study answered 14 binary items. The text says four, but the response matrix is 500 × 14 and the fit lists 14 difficulties. The Rasch model with sex, country and their interaction estimates the between-person residual SD at 0.89 logits (posterior mean, 95% interval 0.78–0.99, four chains, 600 post-warmup draws). The [2PL specification](https://github.com/stan-dev/example-models/blob/e5b7d9e2e9ecc375805c7e49e4a4d4c1882b5e3b/education/rasch_and_2pl/rasch_and_2pl.Rmd#L235-L246) fixes residual variance at one. **Moderate** evidence for the scale distinction, **weak** for B1. This is an older shared mathematics test with one latent person ability. Student ages, peer review and conflicts were unverified. The fit was inspected without re-estimation.
- **Mark E. Glickman (undated, PDF metadata 2016). [The Glicko system](https://github.com/cran/PlayerRatings/blob/3229f664b5a5d0f882406d3acb42d7bc94a931c7/inst/doc/glicko.pdf), pp. 3–6.** Author's technical specification with formulas and a worked chess example. Step 1a calls 1500 rating and 350 deviation defaults and suggests evaluating deviation through game prediction. The later discussion of fitting the time-growth constant concerns a different quantity. No student sample. **Moderate** support for testing forecasts, **none** for a transferable width. The author developed the method. Independent review of this guide is unverified.
- **Alec Stephenson (2012). [Comparing Predictive Performance Of Chess Ratings With The PlayerRatings Package](https://github.com/cran/PlayerRatings/blob/3229f664b5a5d0f882406d3acb42d7bc94a931c7/inst/doc/sweave/ChessRatings.Rnw#L30-L165).** Technical package vignette with Sweave code. The source corpus contains about 1.8 million games by 54,205 players during 1999–2009. The analysis uses the first nine years, tunes on 2006 and validates on 2007. It initializes new Glicko entrants at deviation 300 and reports better prediction than constant-step Elo on validation. The comparison varies entire systems, so it cannot isolate starting width. **Weak** transfer from chess. The author also developed a competing system. Peer review, age distribution and current availability of the external data were unverified.
- **Bob Carpenter, Jonah Gabry & Ben Goodrich ([2025 revision](https://github.com/stan-dev/rstanarm/commits/5865bbeaec67d0999a7cc150f3e4bb47199ff4ef/vignettes/pooling.Rmd)). [Hierarchical Partial Pooling for Repeated Binary Trials](https://github.com/stan-dev/rstanarm/blob/5865bbeaec67d0999a7cc150f3e4bb47199ff4ef/vignettes/pooling.Rmd).** Computational vignette, rstanarm. Reanalyses 18 selected 1970 baseball players using the first 45 at-bats each to predict the remainder. The authors find that even complete pooling is hard to rule out with these data and discuss selection bias. **Moderate** illustration of forward validation and the difficulty of estimating spread, **weak** transfer to one learner's changing skills. Code and named data are available. The analysis was read without rerunning it. Peer review and conflicts were unverified.
- **Limits on the two journal references in ADR-0011.** Mark E. Glickman (1999), [Parameter estimation in large dynamic paired comparison experiments](https://doi.org/10.1111/1467-9876.00159), *Applied Statistics* 48(3), 377–394, and Bradley Efron & Carl Morris (1975), [Data analysis using Stein's estimator and its generalizations](https://doi.org/10.1080/01621459.1975.10479864), *JASA* 70(350), 311–319. The original articles were inaccessible. The first is referenced by Glickman's specification and the second via the vignette's account of Table 1 and sample selection. Original methods beyond those accounts, full samples, replication materials and conflicts remain **unverified**. Neither is used as direct evidence for a B1 or C17 value.
