# How much should one response change estimated pace?

[Issue #308](https://github.com/Mosaic-Labs-Dev/vanilla/issues/308) concerns the answer-time multiplier [B10](../parameters.md#b10). A larger factor means **more** minutes. [ADR-0058](../decisions/0058-expected-time-per-question.md) starts it at one and proposes a normal update on log time. It specifies neither variance.

**Leave both variances and the exclusion thresholds unset for tutoring.** The same quick first answer helped predict a persistently fast synthetic learner and hurt prediction after one fluent solution. The current update beat alternatives under some assumptions and lost under others. Compare the estimates on later sessions before using pace for time budgets or for the rapid-guess baseline in [#168](https://github.com/Mosaic-Labs-Dev/vanilla/issues/168).

## Reconstructing the update

[Synapse, revision 3aae6e5](https://github.com/Mosaic-Labs-Dev/vanilla/tree/3aae6e5), inspected 2026-12-16. These primary technical sources give **strong** evidence of simulator behaviour and **none** for calibration in tutoring.

- [Simulation](../../packages/sim/src/simulate.ts), functions `answer` and `learnFromAnswer`. Let `b = B3[format] × exp(C59 × estimated difficulty)`. The observation is `y = ln(answerMinutes / b)`. Lesson, feedback and switching minutes are separate. Neither the existing speed factor nor total time enters this denominator. The selector multiplies `b` by `exp(m)`, where `m` is the estimated log factor.
- [Original implementation](https://github.com/Mosaic-Labs-Dev/vanilla/commit/00de6da). The initial log mean is zero. Its variance `V₀ = 0.25` is **unverified**. The comment calls the observation SD 0.3 a guess, hence variance `R = 0.09`. With a stationary mean and independent normal errors the code is equivalent to `Vₙ = 1 / (1/V₀ + n/R)` and `mₙ = Vₙ × sum(y) / R`. The next observation moves the mean by `Vₙ / (Vₙ + R) × (y − mₙ)`. The variance shrinks even when the response is an outlier.
- [Hidden students](../../packages/sim/src/students.ts), `makeStudent`. For the matched model, 0.25 is also the **SD** of log speed across simulated people, so that variance is 0.0625. This is a separate assumption. Within-person noise SD is 0.3 in run 001 and 1.45 in [run 002](../evidence/simulator-run-002.md). The latter uses a [second-response estimate](#online-course-response-times) for every simulated answer. Neither sets the selector's R. As in [the timing audit in #295](https://github.com/Mosaic-Labs-Dev/vanilla/blob/cacaa4e/docs/research/168-rapid-guess.md#what-the-current-system-can-establish), the first weight is 0.25 / (0.25 + 0.09) ≈ 0.735. Replacing R alone by 1.45² would give 0.106. Both calculations illustrate sensitivity to the assumed noise.
- [Scoring](../../packages/core/src/selector/score.ts), `expectedMinutes`. If only answer time counts, a common positive factor divides all scores equally and cannot change their order. With [ADR-0065](../decisions/0065-teaching-and-switching-cost-time.md), the selector adds unscaled lesson, expected re-teaching and switching costs. Their shares can differ across candidates, so a ranking can reverse. The generator also scales lesson and re-teaching times by hidden speed. That mismatch matters for any claim about total minutes.
- **Exclusions.** With default settings, the simulator supplies a positive generated time and updates on every answer, including a final question to end on a win. It generates no separate guess or interruption event. ADR-0058 excludes rapid guesses and extreme delays, with both boundaries **unverified**. [ADR-0060](../decisions/0060-detect-fatigue-from-own-baseline.md) combines unusual times and low accuracy for disengagement ([C50](../parameters.md#c50), proposed). That separate criterion cannot establish whether someone stepped away. [A11](../parameters.md#a11) and the [store tests](../../packages/core/test/attempt-store.test.ts) distinguish an absent duration from zero. Neither supports a log ratio.

## What can be estimated?

Even for one item, total log-time variance is the variance of learners’ conditional means **plus** the average of their conditional variances. A single spread across people cannot separate these terms. A learner’s own residuals can still contain format errors, uncertain difficulty, retries, help and interruptions. For example, if the true and estimated slopes agree, error in the predicted difficulty adds `C59 × (true − estimated difficulty)` to the log ratio. Its variance adds independently only if the errors are uncorrelated. Refitting every format baseline and a global multiplier together also needs a reference. Multiplying all baselines by a constant and dividing B10 by it leaves every forecast unchanged.

### Online-course response times

**Rushkin, I., Chuang, I. L. & Tingley, D. H. (2019). [Modelling and Using Response Times in Online Courses](https://doi.org/10.18608/jla.2019.63.10). Journal of Learning Analytics 6(3).** In this observational study, slower submitters in self-paced courses tended to earn higher grades and complete more often ([abstract review](166-fsrs-grades.md#what-response-time-can-and-cannot-tell-us)). That between-learner association cannot identify how much one answer should change an individual forecast.

[Equation 1 of the preprint](https://arxiv.org/pdf/1801.07618) fits a slowness term for each learner alongside question parameters. After accounting for that term, the residual **natural-log** time on question `i` has SD `1/αᵢ` and variance `1/αᵢ²`. The discrimination `αᵢ` is estimated for the question across learners. This separates person speed from residual variation. The latter supplies neither the spread of learner speeds nor a separate noise estimate for one learner across generated questions.

The [reported median discriminations](https://arxiv.org/pdf/1801.07618#page=13) differ by attempt. These conversions evaluate the residual scale at each median.

| Submission | Median time discrimination | Residual log SD | Residual log variance |
|---|---:|---:|---:|
| First | 0.511 | 1 / 0.511 ≈ 1.96 | 1 / 0.511² ≈ 3.83 |
| Second | 0.691 | 1 / 0.691 ≈ 1.45 | 1 / 0.691² ≈ 2.09 |

[Run 002](https://github.com/Mosaic-Labs-Dev/vanilla/pull/76) therefore applies a **retry** scale even to first answers. The study imposed no time cutoff and about 7% of first responses exceeded 24 hours. Elapsed time can include breaks. The study cannot tell us which long times represent active work in a tutoring session. **Moderate** support for modelling person and question effects separately, **weak** transfer to the simulation, and insufficient evidence to set either `V₀` or `R` for eligible answers.

### Sources and access limits

Checked 2026-12-16. The [independent PDF review](https://github.com/Mosaic-Labs-Dev/vanilla/pull/412#pullrequestreview-6365974177) supplied the equation, log scale, submission statistics and the four correlations below. Both linked PDFs returned HTTP 403 in this workspace. I checked the [preprint metadata](https://github.com/Lyken17/arXiv-stats/blob/962662b94533d86dfdd48fa5c8e07992369087af/info/20-Feb/6/paper_info.json#L2123-L2134), [prior transcription of the two medians](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73#issuecomment-7757432001), calculations, mirrored abstracts, code and aggregate tables. Sample sizes, ages and conflicts of interest are **unverified** unless stated. Peer review was not independently checked. No individual response records were accessed.

- **Van der Linden, W. J. (2006). [A lognormal model for response times on test items](https://doi.org/10.3102/10769986031002181). Journal of Educational and Behavioral Statistics 31(2), 181–204.** [Mirrored abstract](https://github.com/elysadine/article-review-learning-time/blob/c5be4a039c590d2b9351ba1a6080fd1cc4c8b45d/README.md#L810-L841). The model distinguishes person speed, item time intensity and discrimination, estimated by Gibbs sampling. Posterior predictive checks on adaptive vocational aptitude test data favoured the lognormal over a normal model. Constraining discrimination to be equal reportedly cost little fit there. **Moderate** for trying log time, **weak** for assuming common residual variance on generated questions.
- **Van der Linden, W. J. (2007). [A hierarchical framework for modeling speed and accuracy on test items](https://doi.org/10.1007/s11336-006-1478-z). Psychometrika 72(3), 287–308.** [Mirrored abstract](https://github.com/elysadine/article-review-learning-time/blob/c5be4a039c590d2b9351ba1a6080fd1cc4c8b45d/README.md#L845-L875). The methodological example combines a normal-ogive response model and lognormal times, with joint inference on their parameters. **Moderate** for separating speed and observed time. Shared-item estimates across examinees cannot be fitted here under [ADR-0006](../decisions/0006-per-student-data-only.md).
- **Van der Linden, W. J. (2009). [Conceptual issues in response-time modeling](https://stat.cmu.edu/~brian/463-663/project-part-two/JEM%202009,%20247-272.pdf). Journal of Educational Measurement 46(3), 247–272.** Page 267 reports correlations between item difficulty and time intensity of **0.65, 0.30, −0.33 and 0.51** across four tests. The negative association cautions against assuming that harder items always take longer. These correlations describe items within tests. They cannot supply a learner’s log-time regression slope or residual variance. **Moderate** support for checking [C59](../parameters.md#c59) locally, **weak** transfer to generated practice.
- **Fox, J.-P., Klotzke, K. & Klein Entink, R. (2021). [LNIRT 0.5.1](https://github.com/cran/LNIRT/blob/8e79cd48ea24809595c1d2af99aeae3195b7724c/DESCRIPTION), CRAN R package.** The [generator](https://github.com/cran/LNIRT/blob/8e79cd48ea24809595c1d2af99aeae3195b7724c/R/simLNIRT.R#L185-L245) has a branch setting item error variance to inverse squared time discrimination. It draws errors separately from person speed. The [time-only example](https://github.com/cran/LNIRT/blob/8e79cd48ea24809595c1d2af99aeae3195b7724c/R/LNRT.R#L29-L40) uses 500 simulated people and 20 items. An [alternative generator](https://github.com/cran/LNIRT/blob/8e79cd48ea24809595c1d2af99aeae3195b7724c/R/simLNIRT_Q.R) allows speed to vary over time. **Strong** for the model distinction from source inspection, **none** for the local variance. The examples were not run.

### A check against real item summaries

**benjiesam (2026). [Item response analysis of an online vocabulary test](https://github.com/benjiesam/vocab-test-irt/blob/40e366fdb9465ddd31475d1dcd9b36ff51bd50c2/README.md), GitHub, revision 40e366f.** This public observational analysis covers 12,173 self-selected Open Psychometrics volunteers in 2017–18. They chose a synonym pair from five words on 45 questions with a penalty for wrong answers and an option to abstain. Exact age distribution and conflicts are **unverified**.

Join the [item medians](https://github.com/benjiesam/vocab-test-irt/blob/40e366fdb9465ddd31475d1dcd9b36ff51bd50c2/outputs/tables/02_item_statistics.csv) to the [two-parameter estimates](https://github.com/benjiesam/vocab-test-irt/blob/40e366fdb9465ddd31475d1dcd9b36ff51bd50c2/outputs/tables/03_2pl_parameters.csv) by `item`. Over all 45 matches the medians span 5.6155–14.448 seconds. Pearson correlation between `ln(median_seconds)` and `b` is 0.677. Fitting an unweighted line with intercept leaves sample SD 0.180 across the 45 residuals (divisor 44). Even within one format, item differences remain after adjusting for estimated difficulty. The [probit calibration](https://github.com/benjiesam/vocab-test-irt/blob/40e366fdb9465ddd31475d1dcd9b36ff51bd50c2/R/03_irt.R#L35-L44) defines difficulty as threshold divided by loading. Transfer to C59 is **unverified**. These are item medians across people. Their spread cannot supply B10’s observation variance.

The [time bands](https://github.com/benjiesam/vocab-test-irt/blob/40e366fdb9465ddd31475d1dcd9b36ff51bd50c2/outputs/tables/02_accuracy_by_response_time.csv) and [grouping code](https://github.com/benjiesam/vocab-test-irt/blob/40e366fdb9465ddd31475d1dcd9b36ff51bd50c2/R/02_descriptives.R#L53-L75) also show why blanket exclusion is risky. Multiplying each count by accuracy gives 62,820 correct of 65,554 answered in 3 to under 5 seconds (95.8%) and 22,856 of 32,114 in 30 to under 600 seconds (71.2%). The bands mix abilities and items, and skip behaviour can vary. **Moderate** confidence in these descriptive contrasts, **none** for attributing intent to a single fast response.

## Synthetic comparison

From the repository root with dependencies installed on Node 24, run

```sh
node --conditions=development --import tsx packages/sim/test/pace-updates.ts
npm test -- packages/sim/test/pace-updates.test.ts packages/core/test/attempt-store.test.ts
npm run check
```

The [replay](../../packages/sim/test/pace-updates.ts) emits JSON lines. Its [tests](../../packages/sim/test/pace-updates.test.ts) check the sequential calculation, uncertain and missing observations, held-out targets and matched picks. They also check the ratio of each adjusted time to its paired wide draw and the added break on each interrupted first response. This is an isolated sensitivity study with invented histories. It reads no course files and changes no historical run.

- **Histories.** Use run 002’s design size of 16 synthetic learners and its 21-day horizon. Give each synthetic learner one timed question per session per day. Rotate through the five [B3 formats](../parameters.md#b3). Use independent standard normal difficulties as in [the simulator](../../packages/sim/src/experiment.ts), here known exactly. Use the [CLI seed](../../packages/sim/src/cli.ts) 1 with [separate streams](../../packages/sim/src/random.ts) keyed by learner for timings and learner plus day for selection. Hold the draws fixed across conditions. Each learner has one constant log factor drawn from N(0, 0.25²).
- **Noise.** Generate minutes as `b × exp(log factor + error)`. Ordinary and wide errors are zero-mean normal with SD 0.3 and 1.45 respectively. Increasing SD also multiplies the mean by changing `exp(SD² / 2)` from 1.046 to 2.861. In a third condition shift the wide errors by `(0.09 − 1.45²) / 2` to keep the ordinary conditional arithmetic mean. This shifts the median too. These [C41](../parameters.md#c41) inputs are stress cases.
- **Timing events.** Starting from ordinary histories, shorten the first time by one wide log SD (multiply by `exp(−1.45)`) to represent one fluent solution. In a paired case shorten **every** time by that factor. Separately, add one [C52 break](../parameters.md#c52) of five minutes to the first time or leave the first observation missing. The latter also shows the effect of perfectly identifying and discarding the interrupted response. Event sizes are test inputs only. No estimator sees a label. A guess with the same recorded time is indistinguishable here.
- **Forecasts.** Before observing each time, use only that learner’s earlier log ratios from positive durations. **Current** reconstructs the historical update above. Skipping missing or zero times extends it only for the replay. **Fixed** always predicts factor one. **Local** substitutes the sample variance of earlier log ratios for R and recomputes the fit from scratch with the same historical prior. It uses fixed pace when the sample variance is undefined or zero. This is a diagnostic control since those cases cannot supply a positive plug-in variance. Early estimates can be unstable. No minimum history for deployment follows from this test.
- **Picks.** Separately feed each forecast factor to the shared [selector](../../packages/core/src/selector/score.ts) before each session. Freeze two unrelated, equally weighted, difficulty-zero items without memories, using the taught and untaught ability pairs from [ADR-0065’s example](../decisions/0065-teaching-and-switching-cost-time.md#check-against-the-pull-of-sampling). Use full focus, no previous item, default [tunables](../../packages/core/tunables.yaml) and identical [Thompson draws](../decisions/0053-pick-by-sampling-uncertainty.md). Compare the winning item and formats with and without additive costs. The selected question never changes the common timing sequence. This isolates a single decision and cannot measure subsequent learning.

### Results

**Cold start.** All three methods make identical forecasts and picks without history. Session 1 mean absolute log error was 0.254 ordinary, 0.907 wide and 1.381 wide with the mean held constant (16 each). The manipulated first times serve only as inputs.

**After one session.** Local still equals fixed. Log error means `mean(abs(ln(forecast / observed)))`. A changed pick is relative to current with full costs.

| History | Current log error | Fixed and local log error | Changed picks out of 16 |
|---|---:|---:|---:|
| Ordinary | 0.249 | 0.277 | 1 |
| Wide | 1.168 | 1.039 | 2 |
| Wide, mean held | 1.191 | 1.366 | 1 |
| One fluent solution | 1.097 | 0.277 | 1 |
| Persistently quick | 0.391 | 1.514 | 1 |
| Interruption | 1.126 | 0.277 | 2 |
| Missing first time | 0.277 | 0.277 | 0 |

**Sessions 3–21.** Each row covers 304 forecasts. Each error cell gives mean absolute log error / mean absolute error in minutes. Pick counts give fixed / local changes relative to current. With answer time alone, **zero** picks changed in any condition or session.

| History | Current | Fixed | Local | Changed picks |
|---|---:|---:|---:|---:|
| Ordinary | 0.258 / 0.510 | 0.307 / 0.607 | 0.259 / 0.512 | 4 / 0 |
| Wide | 1.247 / 5.458 | 1.207 / 5.420 | 1.223 / 5.423 | 8 / 5 |
| Wide, mean held | 1.247 / 2.000 | 1.532 / 2.424 | 1.310 / 2.070 | 4 / 0 |
| One fluent solution | 0.311 / 0.577 | 0.307 / 0.607 | 0.275 / 0.542 | 1 / 0 |
| Persistently quick | 0.266 / 0.125 | 1.529 / 1.567 | 0.271 / 0.125 | 7 / 0 |
| Interruption | 0.328 / 0.666 | 0.307 / 0.607 | 0.302 / 0.610 | 6 / 0 |
| Missing first time | 0.261 / 0.521 | 0.307 / 0.607 | 0.263 / 0.524 | 4 / 2 |

**Uncertainty.** Compute each synthetic learner’s mean paired difference in absolute log error from current, then the average and its Monte Carlo standard error (sample SD of those 16 differences divided by √16). Negative favours the alternative. The last column counts observations within one predictive SD of the estimated log time, `sqrt(Vₙ + R)`, for current / local. Fixed supplies no interval. The local diagnostic ignores uncertainty in its estimated R and withholds the band when it cannot estimate positive variance.

| History | Fixed difference (SE) | Local difference (SE) | Inside band, current / local |
|---|---:|---:|---:|
| Ordinary | +0.048 (0.023) | +0.001 (0.001) | 206/304 · 191/304 |
| Wide | −0.040 (0.023) | −0.024 (0.010) | 59/304 · 189/304 |
| Wide, mean held | +0.285 (0.056) | +0.063 (0.018) | 59/304 · 184/304 |
| One fluent solution | −0.004 (0.024) | −0.036 (0.007) | 177/304 · 279/304 |
| Persistently quick | +1.263 (0.053) | +0.005 (0.003) | 203/304 · 184/304 |
| Interruption | −0.022 (0.023) | −0.026 (0.003) | 168/304 · 269/304 |
| Missing first time | +0.046 (0.022) | +0.001 (0.004) | 204/304 · 180/288 |

In the wide condition, local switched five choices from a lesson followed by a worded question to a practice card. Inspect the paired `predictions.current.full` and `predictions.local.full` in `study()` to check the direction. Its wider uncertainty helped cover observations there, yet one interruption raised later coverage from 191 to 269 out of 304. A wide band alone can cover many observations. In the missing condition the local band first becomes available in session 4.

**Minutes matter.** Across sessions 3–21, realised mean minutes were 2.043 ordinary, 6.129 wide and 2.241 wide with mean held. Equality in expectation leaves finite-sample variation. With the mean held, current had the smallest absolute errors but underpredicted by 1.426 minutes on average against 0.194 for fixed. Exponentiating a normal log prediction gives the median. [Expected marks per minute](../decisions/0003-objective-exam-marks-per-minute.md) needs a budget in minutes. A lognormal mean correction relies on knowing the predictive variance and on the tails representing real work.

## Recommendation and limits

Confidence is **strong** for reproducing these synthetic examples and **weak** for transferring any ranking. The small design assumes exact baselines and difficulty, independent errors and fixed abilities for selection. It never estimates the prevalence of a pause or a guess. It omits missingness related to behaviour, learning, fatigue, carry-over, format-specific pace and the consequences of changing later questions. No exam outcome was tested against [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md).

Keep B10 **Proposed** with neutral factor one. The historical variances stay documented as simulator assumptions. No change to ADR-0058, the live selector or prior results follows.

1. On one learner’s device, retain raw display-to-submit durations ([#144](https://github.com/Mosaic-Labs-Dev/vanilla/issues/144)) and evidence about help, guessing and timing quality separately ([#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244)). Evaluate exclusions against independently observed pauses and fluent solutions. Keep [B4](../parameters.md#b4) open under [#296](https://github.com/Mosaic-Labs-Dev/vanilla/issues/296).
2. Fit on earlier sessions only. Hold format baselines and slope fixed when comparing pace updates. Check residual spread, drift and bias by format, difficulty and attempt number. Separate first attempts from retries and test sensitivity to missing time. A single learner’s later sessions can test forecast performance but cannot identify population variance at cold start.
3. Before adoption, compare later minute bias, absolute errors, prediction-band width and coverage, matched choices and total study cost, including skipped updates. Repeat under the full student models and time budgets, then validate prospectively. No variance, sample requirement or acceptable error trade-off is established. [#73](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73) covers the simulated world and [#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61) and [#285](https://github.com/Mosaic-Labs-Dev/vanilla/issues/285) cover integration.
