# Can one slope represent all questions?

[#287](https://github.com/Mosaic-Labs-Dev/vanilla/issues/287) asks whether to change [C13](../parameters.md#c13) before applying [stored part marks](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165). The current 1.0 is a fixed baseline under [ADR-0010](../decisions/0010-student-model-irt.md), **unverified**.

## What the scale means

[Core](../../packages/core/src/model/irt.ts) uses
`p = g + (1 − g) logistic(a (θ − b))`.
C13 is the coefficient a on the ability gap. At θ = b, the probability is (1 + g)/2 and the derivative is (1 − g)a/4. With a = 1 that derivative is 0.25 for free text and 0.1875 for four options ([A1](../parameters.md#a1)). A format difference in the raw derivative can occur even when a is identical.

If a paper writes `D a (θ − b)`, take the product D × a. If one of its ability units spans s model units, divide that product by s. A shift of origin cancels from the gap. A prior width of [B1](../parameters.md#b1) describes uncertainty about one ability. It supplies no conversion from the spread of abilities across a test population.

With an unknown gap, multiplying both θ and b by s > 0 and dividing a by s leaves every p unchanged. Even with a known nonzero gap, a single binary outcome gives a monotone likelihood for a, and at zero gap the likelihood is flat. A shared slope could be tested against repeated outcomes at independently anchored, varying gaps for one student. Treating the tutor's own changing estimates as those anchors risks measuring errors in ability, [difficulty](155-question-difficulty.md) or forgetting. [ADR-0006](../decisions/0006-per-student-data-only.md) rules out pooling learners to calibrate questions.

## What a comparison must hold fixed

The [selector](../../packages/core/src/selector/score.ts) reads C13 separately from stored-question updates. Changing the global value in [the simulator](../../packages/sim/src/simulate.ts) also changes the simulated answers, lesson target conversion, prerequisite chances and [exam scoring](../../packages/sim/src/students.ts). Compare tutor settings on the same latent abilities, true item slopes, questions and exam. Compare updates on identical observations first. Then let picks diverge, holding the world and available time fixed.

## How much slopes vary

**A school exam shows overlap by format.** In 2005 US grade 8 NAEP mathematics, 145 of 177 calibrated items are binary after scoring adjustments. Across the five subtests, the published a values range from 0.14 to 1.60. [EdSurvey](https://github.com/cran/EdSurvey/blob/8e018754be2aa6bfd3a8cf98043c7c72f7d93131/R/mml.paramtabs.R#L246-L272) sets D = 1.7. The effective logistic coefficients therefore span **0.238 to 2.720** per respective subtest unit, median 1.564. These are descriptive ranges over several scales.

I matched the parameter rows to response labels in the public Primer layout by item ID. The two groups use explicit label patterns as proxies for format. For example, [M066201](https://github.com/cran/NAEPprimer/blob/827371c33b8c0f629aba0829436ca6fff1ae7907/inst/extdata/select/parms/M36NT2PM.fr2#L125) lists options and a multiple-mark code. [M019701](https://github.com/cran/NAEPprimer/blob/827371c33b8c0f629aba0829436ca6fff1ae7907/inst/extdata/select/parms/M36NT2PM.fr2#L164) lists correct, incorrect and illegible responses.

| Binary items | n | Min D × a | Median | Max | Guessing c |
|---|---:|---:|---:|---:|---:|
| Choice labels | 94 | 0.306 | 1.598 | 2.720 | 0.02–0.48 |
| Rater labels | 23 | 0.238 | 1.173 | 2.261 | 0 |
| No layout match | 28 | 0.867 | 1.6065 | 2.652 | 0–0.37 |

The direction can reverse. Within measurement, the two rater-coded items have median 1.9805 versus 1.717 for 15 choice items. Rater-coded work includes diagrams and collapsed categories. The difference in medians could reflect content mix, scoring, or which lower asymptotes were estimated. A1 instead fixes the floor from option count. There is no clean estimate here of a free-text versus choice effect on generated questions. The 32 items with multiple score thresholds use a different likelihood and cannot validate [C69](../parameters.md#c69).

**Two admissions test sections give conflicting evidence for sharing a slope.** I fitted logistic models to published aggregate counts for five binary items each from LSAT sections 6 and 7. Each table represents 1,000 examinee responses to the section. In each fit θ has a standard normal distribution across people, D = 1, the lower asymptote is zero, and item responses are independent given θ. Compare five intercepts plus one common positive slope against five intercepts plus five slopes.

| Section | Common slope | Separate slopes in item order | AIC, common | AIC, separate |
|---|---:|---|---:|---:|
| 6 | 0.755 | 0.826, 0.723, 0.891, 0.688, 0.657 | 4945.88 | 4953.31 |
| 7 | 1.011 | 0.988, 1.081, 1.707, 0.765, 0.736 | 5341.80 | 5337.61 |

Lower AIC (twice the parameter count minus twice the maximised log likelihood) favours sharing on section 6 and separate slopes on section 7. This is a reanalysis, not a result attributed to the original papers. The criterion penalises added parameters on the same data. It does not measure later marks, establish a unique optimum, or identify a transferable common value.

### Sources and limits

All accessed **2026-12-16**. The open files below are technical releases and data, with no independent peer review of these versions or of the calculations here established. Conflicts of interest beyond the noted roles are unverified.

- Sun-joo Lee and Eric Buehler, with Paul Bailey (2021). [NAEPirtparams 1.0.0, IRT Parameters for the National Assessment of Education Progress](https://github.com/cran/NAEPirtparams/tree/b5ff4042f7f158e317191a99b20f2fa83fc8e5c8), CRAN. NCES-derived [item coefficients](https://github.com/cran/NAEPirtparams/blob/b5ff4042f7f158e317191a99b20f2fa83fc8e5c8/man/parameters.Rd) and [adjustments](https://github.com/cran/NAEPirtparams/blob/b5ff4042f7f158e317191a99b20f2fa83fc8e5c8/man/adjustments.Rd). **Moderate** evidence of variation on this older test. Coefficients are rounded, the original calibration sample size and standard errors were unavailable here, and the underlying NCES report could not be checked directly.
- Paul Bailey, Michael Lee and Brian Cramer (2026). [The NAEP Primer 1.0.2](https://github.com/cran/NAEPprimer/blob/827371c33b8c0f629aba0829436ca6fff1ae7907/man/M36NT2PM.dat.Rd), CRAN. The layout describes a 17,606-row US public school subsample from 2005. Only metadata were used. This count does not describe the calibration sample. **Moderate** for response labels, **weak** for transfer to automated free-text scoring. The layout lacks some IDs.
- Paul Bailey et al. (2024). [EdSurvey 4.0.7, Analysis of NCES Education Survey and Assessment Data](https://github.com/cran/EdSurvey/blob/8e018754be2aa6bfd3a8cf98043c7c72f7d93131/DESCRIPTION), CRAN, prepared under an NCES contract. **Strong** for the implemented NAEP multiplier and item classification. Shares contributors with the two releases above. No independent sample or cross-scale conversion.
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
