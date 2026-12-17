# How many paired students does a simulator verdict need?

**Proposal for [#320](https://github.com/Mosaic-Labs-Dev/vanilla/issues/320).** Require a positive lower bound for the gain in expected exam marks in every planned model × horizon cell. Use a paired Student t interval across complete rotations through the held-out papers. With six papers and the replication assumptions below, plan **1,320 paired students per cell**. The [CLI default of 20](../../packages/sim/src/cli.ts) and the historical 16 have no demonstrated power for this purpose.

The number depends on the effect worth detecting and the variation between rotations. The calculation uses a reported 3.49-mark difference as a replication target. Its educational importance is **unverified**. Resolve [#389](https://github.com/Mosaic-Labs-Dev/vanilla/issues/389) and [human review #390](https://github.com/Mosaic-Labs-Dev/vanilla/issues/390) before using this as a confirmation design for [#115](https://github.com/Mosaic-Labs-Dev/vanilla/issues/115). [ADR-0101](../decisions/0101-simulator-intervals.md), [C72](../parameters.md#c72) and [C73](../parameters.md#c73) are Proposed. No default or historical report changes.

## What would count as beating the incumbent?

[ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) requires improvement under every model. Applying it separately at each horizon is a proposed interpretation. Pooling could obscure losses close to the exam. [Run 001](../evidence/simulator-run-001.md#setup) allows ties in prose, although even the [original code](https://github.com/Mosaic-Labs-Dev/vanilla/blob/00de6da/packages/sim/src/report.ts#L101-L115) required strict improvement. A wide interval crossing zero permits harm. Non-inferiority would require a separately justified loss margin.

1. Before running, fix the candidate, incumbent, model set, horizons, primary conditions, input versions, study time, seeds and sample size. Six models at 3, 21 and 90 days give 18 cells. Include any additional required worlds and sweeps explicitly in the denominator. Keep exploratory analyses separate.
2. Use the [#203 pairing rules](203-simulator-pairs.md). The [current reporter](../../packages/sim/src/report.ts) groups by model, horizon, breaks, stop rule, world, end-on-win and sweep. It computes intervals from two or more matched students using 1.96 and has no plan against which to detect a wholly absent scenario. For each student take candidate minus incumbent expected marks out of 100 on the same paper within the same scenario. Verify identical course, seed, overrides and tunables outside the intended contrast. Check the planned roster against the rows, including missing entire cells and missing pairs **even when two or more remain**. Reject duplicate or mismatched records. Keep raw rows private.
3. A pass needs all required lower limits strictly above zero before rounding. Report every non-pass and any missing coverage together as in [#239](https://github.com/Mosaic-Labs-Dev/vanilla/issues/239) and [#248](https://github.com/Mosaic-Labs-Dev/vanilla/pull/248). Distinguish a negative upper limit from an inconclusive interval containing zero. Treat incomplete data, unsupported precision or a circular simulation as inconclusive for validation. Keep observed losses visible. A pass on a subset cannot confirm a rule for [#113](https://github.com/Mosaic-Labs-Dev/vanilla/issues/113).
4. Check actual minutes. [The runner](../../packages/sim/src/simulate.ts) shares daily availability but can overrun it or stop early. In [run 002](../evidence/simulator-run-002/report-main.md), different-learner at three days averaged 221 minutes for full v1 and 215 for FSRS. Without a controlled equal-time design this is a comparison under common availability. Report marks and minutes separately. Pacing or stop-rule effects need their own matched intervention contrasts.

### The unit of uncertainty

[runCells](../../packages/sim/src/experiment.ts) draws one set of item difficulties and estimates, then assigns paper `student % paperCount`. Condition on this course, these papers, this difficulty draw and this world. For P papers, take consecutive blocks of P distinct students in index order starting at zero. Each block covers every paper once. Let Y be its average paired difference. This gives equal weight to each paper and allows paper means and variances to differ.

For B complete rotations, report the mean, Monte Carlo standard error `s(Y)/√B` and interval

```text
mean(Y) ± t(0.975, B − 1) × s(Y) / √B
```

Use sample SD with divisor B − 1. For one paper this reduces to t with pairs minus one degrees of freedom. For multiple papers the cost is fewer degrees of freedom. Fewer than two rotations, nonfinite values, zero sample variance or incomplete rotations cannot support this t calculation. Do not drop partial blocks after seeing results.

The reference distribution is exact for independent, identically distributed normal rotation means. Conditional independence of distinct student streams and a stable generator are assumptions. Bounded marks, rare losses or many zeros can make t inference approximate. Check tail behaviour, paper effects and coverage on independent pilot simulations under plausible nulls including skew. If nominal size is unreliable, withhold confirmation and redesign. Use fresh student streams for confirmation. Changing the CLI seed also changes the shared difficulty draw, so record and separate worlds. Increasing B alone cannot quantify model error or establish real learner gains.

### Joint error

Keep the reporter's two-sided 95% convention. Reading only the lower limit for superiority gives one-sided α = 0.025. For one prespecified joint claim (an intersection-union test), the null is that **at least one** required mean is nonpositive. Under that null pick any such cell j. A false pass requires rejecting j, so its probability is at most the size of test j. No independence or division of α by 18 is needed if each marginal test has the advertised size. These intervals do not give simultaneous 95% coverage.

Selecting **any** successful comparison among K candidates is different. Preselect one primary contrast or, for family error ≤ α, use α/K per joint claim and replace the critical quantile by 1 − α/K. The union bound then applies even with shared controls. Requiring the candidate to beat all comparators together extends the all-cell test. Freeze the family, avoid optional stopping and keep isolated cell wins or losses descriptive unless separately protected.

## What changes in the archives?

The [001](../evidence/simulator-run-001/report-main.md) and [002](../evidence/simulator-run-002/report-main.md) main grids each have eight contrasts × 18 reported intervals with 16 pairs. As a sensitivity check only, keep those units and replace 1.96 by t(0.975, 15) = 2.13145. The old half-width is 8.04% smaller. Under an independent normal pairs model, the one-sided null rejection probability using 1.96 would be 3.44% (`t.sf(1.96, 15)`). Neither design assumption can be checked from the published endpoints.

| Grid | Cells changing to inconclusive | Positive cells before → after |
| --- | --- | --- |
| 001 | C37 different-learner 90 days, prerequisite credit fast-forgetter 3 days, sampling wrong-prerequisites 21 days (previously negative) | 74 → 72 |
| 002 | FSRS different-learner 3 days, sampling wrong-prerequisites 90 days, per-format gains for different-learner 21 days, matched 3 days and wrong-prerequisites 3 days | 101 → 96 |

Run 002's FSRS contrast falls from **18/18 to 17/18**. Its 0.12 to 6.85 interval becomes approximately −0.174 to 7.144. Old greedy stays at 18/18. This checks only the critical value. With six papers and 16 students the rotation is incomplete and the rotation SD unavailable. There is no retrospective C72 verdict.

For printed endpoints L and U let h = (U − L)/2, m = (U + L)/2 and r = 2.13145/1.96 (use full precision). Each transformed endpoint m ± rh is a linear combination of L and U with coefficients (1 ± r)/2 and (1 ∓ r)/2. Rounding to hundredths can therefore shift it by at most 0.005r. All 288 transformed classifications remain stable within that bound. As a cross-check, the midpoint can differ from the printed mean by at most one hundredth.

The [old grouping](https://github.com/Mosaic-Labs-Dev/vanilla/blob/00de6da/packages/sim/src/report.ts#L43-L77) could overwrite sweep settings. Exclude both [001 sweeps](../evidence/simulator-run-001/report-sweeps.md) and [002 sweeps](../evidence/simulator-run-002/report-sweeps.md). The [001](../evidence/simulator-run-001/report-pacing.md) and [002](../evidence/simulator-run-002/report-pacing.md) pacing summaries have no paired intervals to invert. Separate policy means omit within-student covariance. Original verified rows or fresh simulations are required.

### A check on the experimental unit

I used the five-item, two-paper [test course](../../packages/sim/test/sim.test.ts). Save the literal contents of `MAP` and `PAPERS` as Markdown files. Use absolute paths and a fresh output file for each N in 16 and 20.

```sh
npm run sim -- run --map "$MAP" --papers "$PAPERS" --students "$N" \
  --days 3,21 --models matched --policies full-v1,fsrs-due \
  --end-on-win --seed 1 --out "$OUT"
```

Match on student and paper within horizon, subtract FSRS from full v1, then average adjacent differences in student order. The two standard errors are the sample SD of differences divided by √N and the sample SD of those averages divided by √(N/2).

| Pairs | Days | Mean gain | SE using pairs | SE using rotations | Rotation t interval |
| --- | --- | --- | --- | --- | --- |
| 16 | 3 | 10.10 | 3.71 | 2.81 | 3.45 to 16.74 |
| 16 | 21 | 6.95 | 2.53 | 3.09 | −0.37 to 14.26 |
| 20 | 3 | 9.71 | 2.99 | 2.25 | 4.64 to 14.79 |
| 20 | 21 | 7.53 | 2.45 | 3.10 | 0.52 to 14.54 |

Rotation can increase or decrease the estimated uncertainty. Within these nested samples, the Pearson correlations of paired differences across horizons were 0.506 and 0.460. Student seeds recur across horizons. These observations illustrate dependence on one synthetic fixture, with no estimate of the correlation in the archived course.

## How many paired students?

For a planning gain δ > 0 in each cell and rotation SD σ, the t statistic at that alternative has noncentrality δ√B/σ under the normal model. Choose a joint miss budget β = 0.025 to match the nominal false-pass budget. Both budgets are **team judgement, unverified** ([#390](https://github.com/Mosaic-Labs-Dev/vanilla/issues/390)). A smaller power target costs fewer simulations. This choice prioritises avoiding a missed benefit across a large grid.

For M required cells, take the least B ≥ 2 in each cell satisfying

```text
Pr(noncentral t with df B − 1 and ncp δ√B/σ ≤ t(1 − α, B − 1)) ≤ β/M.
```

Use P times the largest B for a common paired student count. The target joint power here is at least 97.5%. The probability of any miss is at most the sum of the marginal miss probabilities, regardless of dependence. Raising marginal power to the 18th would require identical powers and independence. This calculation gives a conditional power target if each true gain is at least δ and each SD no larger than planned. No finite count ensures high power against arbitrarily small improvements.

**Replication example.** Use the weakest displayed FSRS gain in run 002 (3.49) as a design scenario. The test still compares to zero. The historical effect is noisy and selected after seeing results. Its suitability as a smallest worthwhile gain is **team judgement, unverified**, tracked in [#389](https://github.com/Mosaic-Labs-Dev/vanilla/issues/389).

- The [old interval](https://github.com/Mosaic-Labs-Dev/vanilla/blob/00de6da/packages/sim/src/report.ts#L55-L68) gives an upper rounding bound on the reported pair SD of `(h + 0.005)√16/1.96`. The largest bounds are 8.57143 and 16.09184 marks in runs 001 and 002. The latter comes from ADR-0065, different-learner, 90 days (−5.44 to 10.32).
- For the six papers the implied allocation is 3, 3, 3, 3, 2, 2. Write s for overall sample SD and sⱼ for the unknown paper-specific sample SD. Within-paper sums of squares cannot exceed total sums of squares, so `Σ sⱼ² ≤ Σ (nⱼ − 1)sⱼ² ≤ 15s²`. Under independent draws per paper the empirical plug-in SD for a rotation is `√(Σ sⱼ²)/6`. Using the largest bound gives **10.38724**. Only the historical plug-in is bounded this way. Population SD and the realised sample SD of rotation means remain unknown.
- For σ = 10.38724 (unrounded in calculations), M = 18 and δ = 3.49, the cell miss limit is 0.00138889. At 219 rotations the miss probability is 0.00139392, at 220 it is 0.00134282. Thus **220 × 6 = 1,320** students, each simulated under both policies. A full nine-policy grid would cost 213,840 individual runs before sweeps. At that SD, the planned SE is about 0.700 marks and t half-width 1.380.
- Assuming instead homogeneous pair variation with SD 16.09184 gives σ = 16.09184/√6 and **534** students. Under the larger rotation SD, halving the target gain gives **5,226**, a one-mark sensitivity scenario gives **15,882**, and protecting any of eight candidate claims at the original gain gives **1,770**. None is a live default.

Even under independent normal sampling the approximate relative Monte Carlo error of an SD at 16 draws is `1/√(2 × 15)` ≈ 18%. This illustration ignores paper effects and selection of the maximum. Summary rounding is only a small part of the uncertainty. Before confirmation, estimate the SD of actual rotation means in independent pilots for each required cell, include variance uncertainty in sensitivity analyses and recompute at the agreed gain and risk. For example, under normality a pilot with ν degrees of freedom can use the upper SD limit `s × √(ν/χ²(α/M, ν))` from the chi-square pivot, protecting M such limits by the union bound. Its failure risk is separate from conditional power. Record the pilot and freeze the confirmation count before looking at confirmation data. If infeasible, report attainable precision and keep validation pending.

## Reproduce the main-grid and count calculations

Run this from the repository root in Python with SciPy (checked with 1.17.0). The split accounts for the old reports' unescaped separator between model and horizon.

```python
from math import sqrt
from pathlib import Path
from scipy.stats import t, nct

r = t.ppf(.975, 15)/1.96
widths, fsrs = [], []
for run in ("001", "002"):
    report = Path(f"docs/evidence/simulator-run-{run}/report-main.md")
    rows, run_widths = {}, []
    for line in report.read_text().split("## Every rule")[0].splitlines():
        if line.startswith("### "):
            contrast = line[4:].split(":")[0]
        if not line.startswith("| ") or " to " not in line:
            continue
        model, days, n, mean, bounds, label = map(str.strip, line.split("|")[1:-1])
        lo, hi = map(float, bounds.split(" to "))
        mid, half = (lo+hi)/2, (hi-lo)/2
        assert n == "16"
        assert abs(round(100*lo) + round(100*hi) - 2*round(100*float(mean))) <= 2
        a, b = mid-r*half, mid+r*half
        assert min(abs(a), abs(b)) > r*.005
        result = "better" if a > 0 else "worse" if b < 0 else "tie"
        if result != label:
            print(run, contrast, model, days, label, result, a, b)
        rows[contrast, model, days] = result
        run_widths.append((half+.005)*sqrt(16)/1.96)
        if run == "002" and contrast.endswith("FSRS due-only"):
            fsrs.append(float(mean))
    assert len(rows) == 144
    widths.extend(run_widths)
    print(max(run_widths), list(rows.values()).count("better"))
sigma = max(widths)*sqrt(15)/6
delta = min(fsrs)
def miss(k, gain, sd, alpha):
    return nct.cdf(t.isf(alpha, k-1), k-1, gain*sqrt(k)/sd)
def count(gain=delta, sd=sigma, alpha=.025):
    k = 2
    while miss(k, gain, sd, alpha) > .025/18:
        k += 1
    return k*6
print(sigma, delta, count(), count(delta/2), count(1), count(sd=max(widths)/sqrt(6)),
      count(alpha=.025/8))
print([miss(k, delta, sigma, .025) for k in (219, 220)])
```

## Evidence quality

All sources below were inspected on 2026-12-16. The statistical sources describe methods and software, with no learner sample, subject or age. No independent conflict assessment was available. Software authors describe their own tools.

- **Strong for reported arithmetic, weak for transfer.** Mosaic Labs (2026), simulator [run 001](../evidence/simulator-run-001.md) and [run 002](../evidence/simulator-run-002.md), [experiment](https://github.com/Mosaic-Labs-Dev/vanilla/blob/d7bb5ef/packages/sim/src/experiment.ts), [reporter](https://github.com/Mosaic-Labs-Dev/vanilla/blob/d7bb5ef/packages/sim/src/report.ts) and [test course](https://github.com/Mosaic-Labs-Dev/vanilla/blob/d7bb5ef/packages/sim/test/sim.test.ts). Internal, unreviewed simulation data. One university electronics map, six papers, 2,592 main-grid runs per world with shared seeds, plus the separate 64- and 80-row fixture checks here. The project evaluates its own rules. Guessed learning and timing parameters, circular ablations and unavailable original rows limit inference. No human outcomes.
- **Strong for computation.** R Core Team, *R stats*, 2026 snapshot, [paired t interval](https://github.com/wch/r-source/blob/aff2bb1f427340182138da7d2fe5f5add8e38a64/src/library/stats/R/t.test.R#L51-L114) and [noncentral t power](https://github.com/wch/r-source/blob/aff2bb1f427340182138da7d2fe5f5add8e38a64/src/library/stats/R/power.R#L19-L79). SciPy developers, *SciPy 1.17.0*, [ttest_rel](https://github.com/scipy/scipy/blob/v1.17.0/scipy/stats/_stats_py.py#L6855-L6956). Primary implementations reduce paired data to differences. R uses the SD of differences for power. These algorithms cannot validate independence or choose the worthwhile gain.
- **Moderate for simulation planning.** Gasparini A (2018), [rsimsum: Summarise results from Monte Carlo simulation studies](https://doi.org/10.21105/joss.00739), *Journal of Open Source Software* 3(26), 739. [Author manuscript](https://github.com/ellessenne/rsimsum/blob/6041ba7a466228b6c1bd4315d0dc5772c14c5785/inst/JOSS/paper.md) of a peer-reviewed software paper illustrating Monte Carlo error in survival-model simulations. Gasparini and White's 2026 [implementation](https://github.com/ellessenne/rsimsum/blob/6041ba7a466228b6c1bd4315d0dc5772c14c5785/R/performance.R#L179-L195) gives the SD uncertainty approximation above. Its [sample-size helper](https://github.com/ellessenne/rsimsum/blob/6041ba7a466228b6c1bd4315d0dc5772c14c5785/R/nsim.R) uses normal quantiles. We retain t to account for estimated spread.
- **Moderate for the dependence caution.** Homma G (2026), *twoCoprimary* 1.1.1, [power for two continuous outcomes](https://github.com/gosukehommaEX/twoCoprimary/blob/d4e70bff3476254c969920f5aafea6e243cb1ad2/R/power2Continuous.R). Primary software, distinct from a peer-reviewed trial. Bivariate normal joint power explicitly depends on correlation. Its two-arm, two-endpoint calculation does not directly apply to paired scenarios. The all-cell and any-cell bounds above follow from event inclusion without estimating a correlation matrix.

The [Morris et al.](https://doi.org/10.1002/sim.8086) and [Berger](https://doi.org/10.2307/1267823) leads in #320 remain **unverified** here. No results from those papers are assumed. ADR-0055 supplies the project requirement. No source here validates the risk budgets or supplies a smallest educationally meaningful gain.
