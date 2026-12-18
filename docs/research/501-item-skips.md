# When does a learner skip an offered question?

An explicit pass on a displayed question differs from a missed day, an unanswered question at session end and a request for help. [#501](https://github.com/Mosaic-Labs-Dev/vanilla/issues/501) asks how to simulate the first event when comparing future offers in [#498](https://github.com/Mosaic-Labs-Dev/vanilla/issues/498).

The [existing simulator](../../packages/sim/src/simulate.ts) draws attendance once a day. It answers both ordinary questions and the extra question at the end of a session. A skipped day cannot tell us how often the same question would be skipped twice.

**Recommendation for [#649](https://github.com/Mosaic-Labs-Dev/vanilla/issues/649).** Model the decision to pass before drawing correctness. Compare a constant probability with one that varies by difficulty and a learner's tendency to skip. Measure repeat skipping in a separate comparison where every first skip gets another offer. Keep [C91–C94](../parameters.md#c91) unset. There is no calibrated rate for this tutor.

## What counts as an offer?

Count a question once when displayed with a usable way to pass. Count a skip only on the learner's explicit pass. A retry of that same action retains the same offer ID. Record exits, timeouts, help requests and unresolved offers separately. A question filtered out before display ([C39](../parameters.md#c39)) never enters the denominator.

For a fixed observation window report explicit skips per eligible display and each other outcome per display. For repeats, identify the next actual presentation of the same version of the same question to that learner after a skip. Report the lag and divide new explicit skips by those next presentations. Also report first skips still awaiting follow-up, those never offered again by the end of observation, and changed prompts. A different problem about the same concept is a separate comparison.

## What the evidence supports

### A skip can carry different information from an error

Annie M. Johansson, Alexander O. Savi and Abe D. Hofman, *A Problem that Shouldn’t be Skipped: Problem Skipping Limits the Accuracy of Ability Estimates in Online Learning*, [author manuscript](https://github.com/ann1ejohansson/ann1ejohansson.github.io/blob/b04c8027909c1d2c9ea1b6764f6a08816c8eead0/files/preprint-2025.pdf), 2025 file, pp. 9–22. Open full text checked on 16 December 2026. The [author page](https://github.com/ann1ejohansson/ann1ejohansson.github.io/blob/b04c8027909c1d2c9ea1b6764f6a08816c8eead0/views/projects/irtree.html#L58-L74) lists it as in review. Peer review and conflicts of interest unverified. The company data are restricted.

- The observational study used Dutch primary pupils playing a number-sequence game in 2014–2016. The researchers selected stable periods, children with at least ten skips and items played at least 2,000 times. This left 3,795 pupils and 386 items. A wrong answer cost coins. The question-mark button showed the answer. Each item had a 20-second deadline.
- On p. 13 the mean skip proportions were 4.3%, 5.0% and 8.6% at the easy, medium and hard settings. Children could choose the level. These are conditional descriptions of a selected sample. They neither bound university behaviour nor estimate how one learner reacts to a change in item difficulty.
- A model with separate learner and item effects for skipping and conditional error had a lower reported cross-validation error than a fully constrained model (root mean square error 0.3217 versus 0.3268, Table 1). Some accurate pupils also skipped frequently. The item correlation differs between p. 15 (0.77) and Table 1 (0.78). The delayed-button experiment cited on pp. 20–21 is separate. No experimental effect is inferred from this analysis.

**Evidence rating.** Moderate for testing a separate skip decision in this game, weak for transfer to exam practice and none for the probability of skipping the same question again. [ADR-0014](../decisions/0014-confidence-signals.md) requires an attempt before revealing a solution, so a simulated pass here reveals nothing.

**Reproducibility check.** The authors' [preparation script](https://github.com/ann1ejohansson/irtree/blob/a84951a90f325f120139514081a50c8fd556a87a/code/02_irtree_prep.R#L93-L125) produces a skip row and an error row per opportunity. Their [validation script](https://github.com/ann1ejohansson/irtree/blob/a84951a90f325f120139514081a50c8fd556a87a/code/04_irtree_kfolds.R#L15-L56) numbers all rows within learner and decision, then samples from indices 1 through the count of observed outcomes. With error rows missing, correct, incorrect, indices 1 and 2 can be drawn even though the observed indices are 2 and 3. [Scoring](https://github.com/ann1ejohansson/irtree/blob/a84951a90f325f120139514081a50c8fd556a87a/code/04_irtree_kfolds.R#L90-L96) excludes missing outcomes. This is a static check of the public R scripts on 16 December 2026. Their identity with the exact manuscript run and any numerical impact are unverified. For a local fit, hold out whole later encounters and keep both decisions together.

### A second response can be a correction

Riiid, *EdNet*, [public data dictionary](https://github.com/riiid/ednet/blob/27db572eeaf4455a1f6c029ba27e34f78bb49d73/README.md#L78-L112), 4 February 2020 revision, inspected 16 December 2026. First-party documentation of the company's Santa tutoring service in Korea. The release describes two years and 784,309 learners across the release. Ages and participation by event type are unverified. This is a schema audit, with no learner records downloaded.

The KT2 example shows choices c and d for q6425 between one bundle entry and submission. Counting both as offers would manufacture a repeat. [KT3](https://github.com/riiid/ednet/blob/27db572eeaf4455a1f6c029ba27e34f78bb49d73/README.md#L124-L134) records leaving an explanation or lecture. [KT4](https://github.com/riiid/ednet/blob/27db572eeaf4455a1f6c029ba27e34f78bb49d73/README.md#L164-L173) adds no explicit item pass. **Strong** for these event definitions, **none** for deliberate repeat-skip rates. An unanswered item in a bundle may never have been seen.

## A comparison that can separate selection from carryover

For a learner and item at display time, use two stages. First draw the pass. If the learner attempts the question, draw the response under the existing answer model. Compare the following assumptions, with the exact scenario inputs recorded before the run.

1. **No passes.** Reproduce the existing seeded run without consuming any extra random draws.
2. **Constant pass probability.** Run 4.3%, 5.0% and 8.6% separately as borrowed examples from p. 13. They are neither defaults nor confidence limits.
3. **Relative difficulty.** Let x be simulated true question difficulty minus current true ability on the same scale after any teaching. Compare a flat model with a logistic probability whose log odds are a baseline plus a learner effect, an item effect and a slope times x. Keep the simulated truth hidden from the selector. Match the average pass probability on a common set of first exposures to isolate the slope. No slope, intercept or distribution of effects has been estimated. A direct check can assign the lower and higher preprint rates to the easier and harder of two fixed exposures and reverse them as a contrary case. These assignments are hypothetical.

**A repeat can look causal when it is just selection.** Suppose the same learner–question pair has a fixed probability p of passing on each presentation, independent across presentations given p. In a diagnostic that offers every pair twice without feedback, the first-pass probability is E[p]. The probability of passing again after a pass is E[p²] / E[p], which exceeds the first by Var(p) / E[p] for positive E[p] and nonzero variance. High-propensity pairs enter the repeat group more often.

Use an equally weighted pair of the two endpoint examples above. The first probability is 6.45%. Among first skips the second probability is 43/600, about 7.17%, with no carryover at all. Equal weights define this arithmetic counterexample only. Run this exact check from the project root with Node.

```sh
node --input-type=module <<'JS'
import assert from "node:assert/strict";
const a = 43, b = 86, scale = 1000;
const offers = 2 * scale ** 2;
const skipped = (a + b) * scale;
const both = a ** 2 + b ** 2;
assert.equal(skipped * 10000, offers * 645);
assert.equal(both * 600, skipped * 43);
assert.ok(both * offers > skipped ** 2);
JS
```

**Controlled repeats.** Fix the question version, lag and pair-specific marginal probabilities p and q for two offers. The probability of two skips lies between max(0, p + q − 1) and min(p, q). The upper bound follows because both events must occur. The lower follows because their union has probability at most one. Use independent uniform draws for the product pq, one shared draw for the upper bound, and a draw and its complement for the lower bound. Compare each joint probability divided by p only when p is positive. A missing denominator is undefined. These are two-offer comparisons only. For longer histories use the conditional independence model until repeated sequences support a transition model. Report results separately when the policy itself decides who gets another offer.

## Code audit and verification plan

Inspected [Vanilla at a328603](https://github.com/Mosaic-Labs-Dev/vanilla/tree/a328603/packages/sim/src) on 16 December 2026. Strong evidence for the code paths below. There are no participant measurements or policy results here.

- [Attendance](../../packages/sim/src/students.ts#L169-L170) and [daily scheduling](../../packages/sim/src/simulate.ts#L122-L127) implement the missed days in [#73](73-simulated-students.md). A pass is a separate event. Account for it in [ordinary and end-on-win offers](../../packages/sim/src/simulate.ts#L172-L211).
- [The answer function](../../packages/sim/src/simulate.ts#L270-L324) currently teaches before it draws correctness. Preserve completed teaching, topic changes and measured exposure time. A pass must bypass the answer draw, feedback, answer-time fit, practice gain, memory grade and [answer-based belief updates](../../packages/sim/src/simulate.ts#L347-L395). That function also applies the selector’s lesson gain and taught flag. Split those operations out. Test a lesson followed by a pass and a fresh offer. Both the hidden student and selector must retain the lesson exactly once with no practice credit. Check that the last memory review time and [tested-item count](../../packages/core/test/tested-share.test.ts) are unchanged. Record time spent and its effect on focus. A skipped closing offer cannot count as a win. Check that an all-skip session terminates. Require an explicit positive duration for simulated passes and a finite budget. No fallback duration.
- Match students, papers, latent difficulties, calendars and actual available study minutes under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). Use separate, reproducible random draws for skipping, indexed by student, question version and offer ordinal. Preserve the [other streams](../../packages/sim/src/simulate.ts#L96-L99). Include the scenario in the [comparison key](../../packages/sim/src/report.ts) and vary the re-offer policy inside it. Show time left or overrun, offers, attempts, skips, repeats and exam marks. The [last regular question](../../packages/sim/src/simulate.ts#L144) and extra closing question can exceed the budget. Cap actual time in a matched comparison. Report any unequal-cost runs separately. Never give an immediate re-offer free study time.
- [#498](https://github.com/Mosaic-Labs-Dev/vanilla/issues/498) owns policy choice. [#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331) owns the interpretation of help. [#147](https://github.com/Mosaic-Labs-Dev/vanilla/issues/147) could later supply local observations. Compare predictions on later offers for that learner under [ADR-0006](../decisions/0006-per-student-data-only.md). If the tutor never offers a skipped question again, its observed history cannot identify the repeat probability.
