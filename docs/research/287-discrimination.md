# Can one slope represent all questions?

[#287](https://github.com/Mosaic-Labs-Dev/vanilla/issues/287) asks whether to change [C13](../parameters.md#c13) before applying [stored part marks](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165). The current 1.0 is a fixed baseline under [ADR-0010](../decisions/0010-student-model-irt.md), **unverified**.

**Recommendation, proposed pending [human review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/327).** Keep one fixed 1.0 in both paths as a comparator. Leave [the tunables](../../packages/core/tunables.yaml) unchanged. The strongest case for a steeper slope is the simulated mark gain below. That result depends on a single review decision and comes with worse ability estimates. The external tests show slope variation on different scales and disagree on whether separate slopes help.

Before replacing 1.0, compare forecasts on the same learner's later unaided attempts, including a separate comparison by format. Freeze pre-answer ability, difficulty and guessing assumptions to isolate the slope, then replay the entire update sequence separately under each candidate. Track forecast errors by format and delay. Keep uncertainty about the difficulty scale explicit. Test the effect on marks at matched study time across [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) scenarios. This is a validation proposal only. There is no automatic fitting or adoption threshold.

## What the scale means

[Core](../../packages/core/src/model/irt.ts) uses
`p = g + (1 − g) logistic(a (θ − b))`.
C13 is the coefficient a on the ability gap. At θ = b, the probability is (1 + g)/2 and the derivative is (1 − g)a/4. With a = 1 that derivative is 0.25 for free text and 0.1875 for four options ([A1](../parameters.md#a1)). A format difference in the raw derivative can occur even when a is identical.

If a paper writes `D a (θ − b)`, take the product D × a. If one of its ability units spans s model units, divide that product by s. A shift of origin cancels from the gap. A prior width of [B1](../parameters.md#b1) describes uncertainty about one ability. It supplies no conversion from the spread of abilities across a test population.

With an unknown gap, multiplying both θ and b by s > 0 and dividing a by s leaves every p unchanged. Even with a known nonzero gap, a single binary outcome gives a monotone likelihood for a, and at zero gap the likelihood is flat. A shared slope could be tested against repeated outcomes at independently anchored, varying gaps for one student. Treating the tutor's own changing estimates as those anchors risks measuring errors in ability, [difficulty](155-question-difficulty.md) or forgetting. [ADR-0006](../decisions/0006-per-student-data-only.md) rules out pooling learners to calibrate questions.

## What a comparison must hold fixed

The [selector](../../packages/core/src/selector/score.ts) reads C13 separately from stored-question updates. Changing the global value in [the simulator](../../packages/sim/src/simulate.ts) also changes the simulated answers, lesson target conversion, prerequisite chances and [exam scoring](../../packages/sim/src/students.ts). Compare tutor settings on the same latent abilities, true item slopes, questions and exam. Compare updates on identical observations first. Then let picks diverge, holding the world and available time fixed.

### One marked answer and one later review

[Reproducible check](../../packages/sim/test/discrimination.ts), Node 24.22.3, inspected and run 2026-12-16 against [revision d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5efaceaa92d3dd15c31279a437fa4e7e73e6). From the repository root after normal setup, run both commands. They emit one JSON object per condition and check the two C13 paths, the card format, finite results and identical marks for identical picks.

```sh
npx tsx --conditions=development packages/sim/test/discrimination.ts 32768 thompson
npx tsx --conditions=development packages/sim/test/discrimination.ts 32768 mean
```

- Each replicate has two independent, equally weighted items. Their hidden slopes are the pair in the table. Each row compares a single common tutor slope of 0.5, 1 or 2 against **the same pair**. Halving and doubling C13 are reciprocal stress tests. The range lies inside several observed ranges below on their respective scales. The scenarios and 32,768 seeds (0–32,767) are experimental choices, with no assumed prevalence or sample-size rule.
- Draw independent abilities from the [A9/B1 prior](../decisions/0057-cold-start-average-wide-uncertainty.md) and true difficulties from a standard normal as in [the simulator](../../packages/sim/src/experiment.ts). Give the tutor exact difficulties or add independent normal errors with SD [1.17](../evidence/simulator-run-002-difficulty.md), an **unverified** [C41](../parameters.md#c41) scenario. Draw one binary mark per item using the hidden slope, true difficulty and A1 for free text or four options. Reuse it across arms. The simulated abilities stay constant.
- Apply [updateAbility](../../packages/core/src/model/irt.ts) once per mark. Measure root mean squared error (RMSE) of the updated mean against the true ability. Also measure the expected squared prediction error (Brier score) on an independent, unaided binary probe at the same difficulty and slope before forgetting. This probe has no guessing floor. For true probability p and prediction q from `expectedChanceCorrect`, score p(1 − q)² + (1 − p)q². Lower is better on both measures.
- Supply each taught item with an identical [FSRS](../../packages/core/src/model/fsrs.ts) memory from a separate Good event on day zero (B6, B7). Three days later, call [pickNext](../../packages/core/src/selector/score.ts) with fresh focus, unit speed, no prerequisites, shared standard normal draws for [Thompson sampling](../decisions/0053-pick-by-sampling-uncertainty.md) and [v0 projection](../decisions/0051-score-by-change-in-exam-day-marks.md). One fixed-duration card slot is available to every arm. B7 is the current YAML placeholder ([#313](https://github.com/Mosaic-Labs-Dev/vanilla/issues/313)). It sets a due date which v0 ignores. The selector still predicts costs from its defaults. There are no further reviews before the exam three days later.
- Before running any tutor arm, calculate each item's expected free-response exam mark if skipped and if reviewed. The first is p × unchanged exam recall. For the second, average exam recall after Good and Again using probability of Good = p × recall now, then multiply by p. This matches the simulated card answer model. The selector itself uses recall alone to weight review outcomes. These assumptions about forgetting and grading are unresolved ([#311](https://github.com/Mosaic-Labs-Dev/vanilla/issues/311), [ADR-0077](../decisions/0077-fsrs-review-grades.md)). The exam total adds the chosen item's reviewed mark to the other item's skipped mark.

### Sensitivity results

With Thompson sampling, **doubling C13 increased expected exam marks in all 16 rows, yet increased ability RMSE in all 16**. For true slopes 0.5 and 2 with exact difficulty and text marks, it changed 5.7% of picks and gained 0.00134 marks out of two. The Brier score rose from 0.2053 to 0.2161. A steeper model can make a useful pick here while giving worse forecasts. Halving C13 improved RMSE when both true slopes were low (0.5 and 1) but lost marks in every row.

MC means a multiple-choice diagnostic. Each triple lists results for **0.5 / 1 / 2**. Pick changes give percentages for **0.5 / 2** versus 1. Marks are out of two. Each Δ is a mean paired change from 1 with its Monte Carlo standard error in parentheses (sample SD of within-seed differences divided by √32,768). Rows reuse seeds. These errors cover simulation noise in a row only.

| True slopes | Error SD | Mark | Ability RMSE | Probe Brier | Picks changed % | Marks at 1 | Δ at 0.5 (SE) | Δ at 2 (SE) |
|---|---:|---|---|---|---:|---:|---:|---:|
| 1/1 | 0 | text | 1.3202/1.2871/1.3140 | 0.2156/0.2066/0.2203 | 5.6/5.6 | 0.86386 | -0.00127 (0.00007) | +0.00113 (0.00007) |
| 1/1 | 0 | MC | 1.3957/1.3792/1.3928 | 0.2205/0.2141/0.2218 | 4.0/4.1 | 0.86205 | -0.00055 (0.00006) | +0.00079 (0.00006) |
| 1/1 | 1.17 | text | 1.3259/1.3211/1.4142 | 0.2275/0.2234/0.2293 | 5.6/6.5 | 0.86267 | -0.00152 (0.00007) | +0.00148 (0.00007) |
| 1/1 | 1.17 | MC | 1.3987/1.3930/1.4307 | 0.2334/0.2365/0.2454 | 3.7/4.1 | 0.86086 | -0.00074 (0.00006) | +0.00089 (0.00006) |
| 0.5/1 | 0 | text | 1.3679/1.3703/1.4293 | 0.2258/0.2258/0.2498 | 5.9/5.9 | 0.85740 | -0.00079 (0.00006) | +0.00070 (0.00006) |
| 0.5/1 | 0 | MC | 1.4223/1.4239/1.4535 | 0.2288/0.2289/0.2430 | 4.1/4.2 | 0.85614 | -0.00033 (0.00005) | +0.00049 (0.00005) |
| 0.5/1 | 1.17 | text | 1.3737/1.4042/1.5283 | 0.2374/0.2417/0.2578 | 5.8/6.7 | 0.85653 | -0.00106 (0.00006) | +0.00097 (0.00006) |
| 0.5/1 | 1.17 | MC | 1.4250/1.4370/1.4906 | 0.2414/0.2503/0.2651 | 3.8/4.3 | 0.85524 | -0.00046 (0.00005) | +0.00061 (0.00005) |
| 0.5/2 | 0 | text | 1.3347/1.3130/1.3508 | 0.2160/0.2053/0.2161 | 5.6/5.7 | 0.86567 | -0.00150 (0.00007) | +0.00134 (0.00008) |
| 0.5/2 | 0 | MC | 1.4032/1.3918/1.4099 | 0.2213/0.2144/0.2207 | 4.0/4.1 | 0.86366 | -0.00071 (0.00006) | +0.00084 (0.00006) |
| 0.5/2 | 1.17 | text | 1.3406/1.3474/1.4515 | 0.2279/0.2222/0.2254 | 5.8/6.4 | 0.86450 | -0.00179 (0.00008) | +0.00176 (0.00008) |
| 0.5/2 | 1.17 | MC | 1.4063/1.4060/1.4488 | 0.2343/0.2368/0.2444 | 3.7/4.2 | 0.86247 | -0.00079 (0.00006) | +0.00098 (0.00007) |
| 1/2 | 0 | text | 1.2857/1.2259/1.2281 | 0.2058/0.1861/0.1866 | 5.3/5.4 | 0.87205 | -0.00193 (0.00008) | +0.00170 (0.00008) |
| 1/2 | 0 | MC | 1.3763/1.3461/1.3472 | 0.2130/0.1996/0.1996 | 3.9/4.0 | 0.86953 | -0.00089 (0.00007) | +0.00110 (0.00007) |
| 1/2 | 1.17 | text | 1.2916/1.2607/1.3308 | 0.2180/0.2039/0.1969 | 5.6/6.2 | 0.87062 | -0.00223 (0.00009) | +0.00218 (0.00009) |
| 1/2 | 1.17 | MC | 1.3796/1.3610/1.3871 | 0.2262/0.2229/0.2247 | 3.6/4.1 | 0.86805 | -0.00107 (0.00007) | +0.00123 (0.00007) |

**Countercheck with point estimates.** After seeing the sampled results, I repeated the same 16 rows with `sampling: "mean"`. Updates and probe errors were identical. With true slopes 0.5 and 1, exact difficulty and text marks, doubling C13 now *lost* 0.00017 marks (SE 0.00003), versus a gain of 0.00070 (SE 0.00006) with sampling. With noisy difficulty it gained 0.00070 (SE 0.00005) even under point estimates. The sign can depend on both policy and difficulty error. This check holds the update and selector slopes together, so it cannot apportion the change between those two paths.

**Strong evidence of sensitivity in this fixture, weak for a real course.** The same project implements the scorer and the simulator, with no independent replication. The prior matches the simulated ability spread by construction. There is no lesson, timed course, multi-item credit, marking error, prerequisite or repeated adaptive sequence. Equal actual slot lengths remove the cost of picking a slower item. The end point is expected marks on a two-item exam after one decision. The [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) policy comparison across learner models and horizons is still required before changing the selector.

## How much slopes vary

**A school assessment shows overlap by format.** In the 2005 US National Assessment of Educational Progress (NAEP) for grade 8 mathematics, 145 of 177 calibrated items are binary after scoring adjustments. Across the five subtests, the published a values range from 0.14 to 1.60. [EdSurvey](https://github.com/cran/EdSurvey/blob/8e018754be2aa6bfd3a8cf98043c7c72f7d93131/R/mml.paramtabs.R#L246-L272) sets D = 1.7. The effective logistic coefficients therefore span **0.238 to 2.720** per respective subtest unit, median 1.564. These are descriptive ranges over several scales.

Item IDs link the parameter rows to response labels in the public Primer layout. The two groups use explicit label patterns as proxies for format. For example, [M066201](https://github.com/cran/NAEPprimer/blob/827371c33b8c0f629aba0829436ca6fff1ae7907/inst/extdata/select/parms/M36NT2PM.fr2#L125) lists options and a multiple-mark code. [M019701](https://github.com/cran/NAEPprimer/blob/827371c33b8c0f629aba0829436ca6fff1ae7907/inst/extdata/select/parms/M36NT2PM.fr2#L164) lists correct, incorrect and illegible responses.

| Binary items | n | Min D × a | Median | Max | Guessing c |
|---|---:|---:|---:|---:|---:|
| Choice labels | 94 | 0.306 | 1.598 | 2.720 | 0.02–0.48 |
| Rater labels | 23 | 0.238 | 1.173 | 2.261 | 0 |
| No layout match | 28 | 0.867 | 1.6065 | 2.652 | 0–0.37 |

The direction can reverse. Within measurement, the two rater-coded items have median 1.9805 versus 1.717 for 15 choice items. Rater-coded work includes diagrams and collapsed categories. The difference in medians could reflect content mix, scoring, or which lower asymptotes were estimated. A1 instead fixes the floor from option count. There is no clean estimate here of a free-text versus choice effect on generated questions. The 32 items with multiple score thresholds use a different likelihood and cannot validate [C69](../parameters.md#c69).

**Two admissions test sections give conflicting evidence for sharing a slope.** I fitted logistic models to published aggregate counts for five binary items each from LSAT sections 6 and 7. The pattern counts sum to 1,000 examinees per section. In each fit θ has a standard normal distribution across people, D = 1, the lower asymptote is zero, and item responses are independent given θ. Compare five intercepts plus one common positive slope against five intercepts plus five slopes.

| Section | Common slope | Separate slopes in item order | AIC, common | AIC, separate |
|---|---:|---|---:|---:|
| 6 | 0.755 | 0.826, 0.723, 0.891, 0.688, 0.657 | 4945.88 | 4953.31 |
| 7 | 1.011 | 0.988, 1.081, 1.707, 0.765, 0.736 | 5341.80 | 5337.61 |

Lower AIC (twice the parameter count minus twice the maximised log likelihood) favours sharing on section 6 and separate slopes on section 7. These AICs are calculated from the released counts. The criterion penalises added parameters on the same data. It does not measure later marks, establish a unique optimum, or identify a transferable common value.

### Sources and limits

All accessed **2026-12-16**. The open files below are technical releases and data, with no independent peer review of these versions or of the calculations here established. Conflicts of interest beyond the noted roles are unverified.

- Sun-joo Lee and Eric Buehler, with Paul Bailey (2021). [NAEPirtparams 1.0.0, IRT Parameters for the National Assessment of Education Progress](https://github.com/cran/NAEPirtparams/tree/b5ff4042f7f158e317191a99b20f2fa83fc8e5c8), CRAN. NCES-derived [item coefficients](https://github.com/cran/NAEPirtparams/blob/b5ff4042f7f158e317191a99b20f2fa83fc8e5c8/man/parameters.Rd) and [adjustments](https://github.com/cran/NAEPirtparams/blob/b5ff4042f7f158e317191a99b20f2fa83fc8e5c8/man/adjustments.Rd). **Moderate** evidence of variation on this older test. Coefficients are rounded, the original calibration sample size and standard errors were unavailable here, and the underlying NCES report could not be checked directly.
- Paul Bailey, Michael Lee and Brian Cramer (2026). [The NAEP Primer 1.0.2](https://github.com/cran/NAEPprimer/blob/827371c33b8c0f629aba0829436ca6fff1ae7907/man/M36NT2PM.dat.Rd), CRAN. The layout describes a 17,606-row US public school subsample from 2005. Only metadata were used. This count does not describe the calibration sample. **Moderate** for response labels, **weak** for transfer to automated free-text scoring. The layout lacks some IDs.
- Paul Bailey et al. (2024). [EdSurvey 4.0.7, Analysis of NCES Education Survey and Assessment Data](https://github.com/cran/EdSurvey/blob/8e018754be2aa6bfd3a8cf98043c7c72f7d93131/DESCRIPTION), CRAN, prepared under an NCES contract. **Strong** for the implemented NAEP multiplier and item classification. Shares contributors with the two releases above. No independent sample or cross-scale conversion.
- Daniel C. Furr (2017). [Rasch and two-parameter logistic item response models with latent regression](https://github.com/stan-dev/example-models/blob/e5b7d9e2e9ecc375805c7e49e4a4d4c1882b5e3b/education/rasch_and_2pl/rasch_and_2pl.html#L533-L709). Stan technical case study. A systematic subset of 500 Australian and Japanese students from the First International Mathematics Study. The matrix and fit show 14 binary items despite prose saying four. [Stan code](https://github.com/stan-dev/example-models/blob/e5b7d9e2e9ecc375805c7e49e4a4d4c1882b5e3b/education/rasch_and_2pl/rasch_and_2pl.html#L452-L473) uses αθ − β and fixes residual ability SD at one given covariates. Posterior mean α runs from 0.18 to 2.23, with 600 retained draws across four chains. **Moderate** for slope heterogeneity in this example, **weak** for transfer. Different population, uncertain ages here, prior dependence, and a worked analysis with code and output rather than a replication in this review.
- Philip Chalmers (2026). [mirt 1.49, Multidimensional Item Response Theory](https://github.com/cran/mirt/tree/283d82b898f6d1a04d6660159f2ce186e05c0d37), CRAN. [LSAT6](https://github.com/cran/mirt/blob/283d82b898f6d1a04d6660159f2ce186e05c0d37/man/LSAT6.Rd) and [LSAT7](https://github.com/cran/mirt/blob/283d82b898f6d1a04d6660159f2ce186e05c0d37/man/LSAT7.Rd) credit Thissen (1982) and Bock and Lieberman (1970) respectively. I used the frequency tables directly. **Moderate** evidence for these tables, **weak** for transfer. They are historical, short, lack participant ages and sampling detail here, and may represent overlapping populations.
- David Magis, Gilles Raiche and Juan Ramon Barrada (2022). [catR 3.17, Generation of IRT Response Patterns under Computerized Adaptive Testing](https://github.com/cran/catR/tree/112a2efb6621fed446a5df4b1467e4bfe937ab81), CRAN. [Pi](https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/R/Pi.R#L1-L13) implements D × a, with [D = 1 by default and 1.702 for an approximate normal metric](https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/man/Pi.Rd). **Strong** for the implementation. In [85 three-parameter items](https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/data/tcals.txt) from the [1998 TCALS English placement test](https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/man/tcals.Rd) for incoming Québec college students, the raw a column spans 0.407–3.983, median 1.935. **Weak** for C13. The package default alone cannot establish the original calibration multiplier. The ability units, student count and ages remain unverified. Lord (1980) in ADR-0010 was not independently checked.

### Reproduce the external comparisons

Use the pinned releases above. No student records are needed. These R commands specify the table filters and export the aggregate LSAT counts. I read the serialized columns directly and used the equivalent filters, without running R.

```r
p <- subset(NAEPirtparams::parameters, year == 2005 & level == 8 & subject == "Mathematics")
stopifnot(nrow(p) == 177, !anyDuplicated(p$NAEPid))
p <- subset(p, is.na(d1))
key <- readLines(system.file("extdata/select/parms/M36NT2PM.fr2", package = "NAEPprimer"))
x <- key[match(p$NAEPid, substr(key, 1, 7))]
f <- ifelse(grepl(" 1A.* 2B.* 3C.* 4D.*0Multiple", x), "choice",
            ifelse(grepl("[(]R1[)].*Illegible", x), "rated", "unknown"))
describe <- function(v) c(length(v), min(v), median(v), max(v))
by(1.7 * p$a, f, describe)
by(1.7 * p$a, list(f, p$subtest), describe)
by(p$c, f, range)
write.csv(mirt::LSAT6, "LSAT6.csv", row.names = FALSE)
write.csv(mirt::LSAT7, "LSAT7.csv", row.names = FALSE)
```

Marginal maximum likelihood in Python with SciPy 1.17.0. Gauss–Hermite orders 41 and 121 gave the same rounded common slopes and AICs as 81.

```python
import numpy as np
from scipy.optimize import minimize
from scipy.special import roots_hermitenorm

for section in ("LSAT6", "LSAT7"):
    counts = np.loadtxt(section + ".csv", delimiter=",", skiprows=1)
    Y, n = counts[:, :-1], counts[:, -1]
    z, w = roots_hermitenorm(81)
    w /= sum(w)
    def nll(x):
        t = z[:, None] * np.exp(x[5:]) + x[:5]
        probs = np.exp(Y @ t.T - np.logaddexp(t, 0).sum(axis=1)) @ w
        return -(n @ np.log(probs))
    for k in (1, 5):
        fit = minimize(nll, np.zeros(5+k), method="BFGS", tol=0.0001)
        assert fit.success
        print(section, np.exp(fit.x[5:]), 2*(fit.fun+5+k))
```
