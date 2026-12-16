# What can deferring a memory update change?

[Study #340](https://github.com/Mosaic-Labs-Dev/vanilla/issues/340) · [Decision pending in #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) · [B24](../parameters.md#b24) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md)

**Keep deferral as a baseline for testing only.** In the simulation its seven-day forecast can be too high, exactly right or too low. Counting flagged wrong guesses as lapses increases update coverage. It reduces immediate repeats under one selector projection and increases them under the other. Neither result establishes the best policy for an exam learner. No learner records were used.

## Comparison

For an existing memory, the [worked example](166-fsrs-grades.md#why-the-distinction-matters) predicts recall of 0.774 after deferral and 0.684 after Again. If the same learner's true probability on the same later probe is q, the signed errors are 0.774 − q and 0.684 − q. Deferral raises the forecast here. Either forecast could be too high or too low. The order can even change with probe delay, since an update resets the review clock.

Measure three policies on the same observations.

- **Defer** uses the proposed B24 mapping. Count a separately established failure once. Keep ambiguous evidence and leave the memory untouched.
- **Again** changes one decision. A flagged wrong guess without a separate verdict also counts as a lapse.
- **Discount** gives that additional lapse weight w by taking the Again branch with probability w and otherwise deferring. Evaluate both branches exactly for the whole interval 0 < w < 1. This compares intact FSRS states without averaging timestamps or inventing a fractional rating. All three treat a guess that happened to be correct alike.

For a per-case statistic T or its mean over fixed cases, the expected value under discounting is T(defer) + w × [T(again) − T(defer)]. For a nonlinear loss or a selector pick, compute T separately in each branch before mixing. This identity gives a full sensitivity analysis for this particular randomised rule. Other ways to discount evidence, including how to handle partial marks, are separate questions in [#339](https://github.com/Mosaic-Labs-Dev/vanilla/issues/339).

Count updates over **all eligible item attempts** in each format. Score forecasts on common later unaided probes, including those after deferrals. Keep the probe fixed even when the selector would immediately choose a different item. Compare the next pick on matched histories with the same alternatives and ability draws in a separate branch. A repeated pick can displace another item, but its value depends on the consequences of studying each item.

## Reproduce

From the repository root with Node 24 and the workspace dependencies installed, run the following offline.

```sh
node --conditions=development --import tsx packages/sim/src/deferral-report.ts
node_modules/.bin/vitest run packages/sim/test/deferral.test.ts
```

[Experiment](../../packages/sim/src/deferral.ts) · [Report](../../packages/sim/src/deferral-report.ts) · [Tests](../../packages/sim/test/deferral.test.ts) · [Base revision](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5ef)

Each case resets to the same existing memory. The [B6](../parameters.md#b6) fixture starts with Good on 1 January 2026 at 09:00 UTC. The assigned attempt occurs three days later. Use the [core's FSRS](../../packages/core/src/model/fsrs.ts) and the selector's existing planned retention for due dates ([ADR-0072](../decisions/0072-selector-v1-working-choices.md)). A deferral preserves the original timestamp, difficulty and stability. No onset rule is inferred.

### Who gets an update?

Use one example of each of these events in every [practice format](../../packages/core/src/selector/score.ts).

| Observed evidence | Defer | Again | Discount |
| --- | --- | --- | --- |
| Clear unaided recall | Good | Good | Good |
| Clear unaided failure | Again | Again | Again |
| Established failure despite help | Again | Again | Again |
| Independent failure then assisted success | Again once | Again once | Again once |
| Assisted success without an earlier verdict | Skip | Skip | Skip |
| Flagged right guess | Skip | Skip | Skip |
| Flagged wrong guess | Skip | Again | Again with probability w |
| Unknown retrieval verdict | Skip | Skip | Skip |

Skip here means withholding the memory update. Guesses are supplied flags, with no separate failure. A flagged correct response in free text is possible as a report of uncertainty. No uniform chance process or timing detector is assumed. For multiple choice only, add one correct and one incorrect option without separate evidence or a flag. Both defer in all arms. Other multiple-choice cases use the evidence in their row, such as an independently marked explanation.

| Format | Eligible | Defer updates | Again updates | Expected Discount updates |
| --- | ---: | ---: | ---: | ---: |
| Worded | 8 | 4 | 5 | 4 + w |
| Card | 8 | 4 | 5 | 4 + w |
| Open-ended | 8 | 4 | 5 | 4 + w |
| Drawing | 8 | 4 | 5 | 4 + w |
| Multiple choice | 10 | 4 | 5 | 4 + w |
| Total | 42 | 20 | 25 | 20 + 5w |

These counts reflect the **chosen examples**. The apparent format gap comes entirely from including two extra option-only cases. With only those cases coverage falls to zero for all three policies. For any mix, the gain in coverage from Again equals the share of eligible attempts that are flagged wrong guesses without an independent verdict. Discount gains w times that share. An answer-level accuracy rate or the [A1](../parameters.md#a1) guessing floor cannot supply it.

### Bias on common probes

The [simulator's hidden memories](../../packages/sim/src/students.ts) supply the exact probability q of later recall. A clear unaided retrieval leaves a Good trace. Each established failure leaves one Again trace, even if a later hint works. The latter assumption needs testing in [#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331). For the other 22 cases, vary the hidden effect independently of policy. Stress three possibilities across those cases together.

- **Lapse** models a failed retrieval followed by review.
- **No trace** models disengagement or no effective practice.
- **Reinforcement** models a successful refresh, for example through feedback.

These are sensitivity tests. Assigning the same effect to every ambiguous event is deliberately extreme. No memory law or proportion of each behaviour is established. The matched world uses B6 for truth as well as prediction. The fast and slow worlds run its clock at twice and half speed. The power-law world adds a trace for any review regardless of grade. The latter three challenge the model assumptions ([C41](../parameters.md#c41)). The probe reads memory without another intervening review. It measures recall alone, separate from difficulty, ability and answer correctness.

Signed bias is the mean of forecast p minus q across all 42 cases. Positive means overprediction. Expected Brier loss for each binary probe is q(1 − p)² + (1 − q)p². Lower is better. The table rounds after aggregation. The two loss columns also give the endpoints for Discount, whose expected loss interpolates between them.

| Probe delay | Truth | Ambiguous effect | Mean q | Defer bias | Again bias | Discount bias | Defer loss | Again loss |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 7 days | Matched | Lapse | .71417 | +.04750 | +.03671 | +.04750 − .01080w | .20156 | .20058 |
| 7 days | Matched | No trace | .76167 | .00000 | −.01080 | −.01080w | .17550 | .17648 |
| 7 days | Matched | Reinforcement | .84830 | −.08663 | −.09742 | −.08663 − .01080w | .12796 | .13251 |
| 7 days | Fast | No trace | .70401 | +.05766 | +.04686 | +.05766 − .01080w | .20417 | .20369 |
| 7 days | Slow | No trace | .81612 | −.05446 | −.06525 | −.05446 − .01080w | .14920 | .15157 |
| 7 days | Power law | Lapse | .91240 | −.15073 | −.16152 | −.15073 − .01080w | .10868 | .11264 |
| 0.01 day | Matched | Lapse | .99791 | −.06126 | −.04734 | −.06126 + .01392w | .00925 | .00762 |
| 0.01 day | Matched | No trace | .93665 | .00000 | +.01392 | +.01392w | .05589 | .05752 |

The report gives all 24 combinations. Across the 12 seven-day scenarios the signed error ranges from −.15073 to +.09923 for Defer and −.16152 to +.08844 for Again. These are ranges over assumptions, without probabilities attached. The short delay comes from the [FSRS tests](../../packages/core/test/fsrs.test.ts). For the five flagged wrong guesses, Again predicts .99765 versus .88069 after deferral at that delay. The review resets elapsed time. At seven days, reduced stability matters more and the order reverses (.68368 versus .77437). Multiplying either difference by 5/42 gives the Discount slope. Without flagged wrong guesses the policies coincide.

The sign of a change in bias says little about which forecast is closer. At seven days, changing a wrong guess to Again helps Brier loss under matched lapses but hurts under matched reinforcement. In the fast world it can even offset model error despite no true trace. Comparing losses **within** each row keeps the same q. Comparing across rows also changes the probe's inherent variability. Randomly choosing between endpoints cannot improve expected one-step loss beyond the better endpoint for a fixed mix. A model that averages probabilities before evaluating the loss is a different candidate.

### What if only failures count?

The main comparison varies **wrong guesses**. To isolate the concern in ADR-0077, also take the ten assisted cases with no earlier independent verdict. Grade the five demonstrated failures despite help as Again in both arms. Withhold the five assisted successes in one arm and grade them Good in a diagnostic control. This control tests the effect of withholding successes and supplies no evidence that help establishes recall.

| Matched truth for assisted success | Bias if only failures count, 7 days | Bias if both count, 7 days |
| --- | ---: | ---: |
| Lapse | +.04534 | +.12803 |
| No trace | .00000 | +.08269 |
| Reinforcement | −.08269 | .00000 |

Withholding successes lowers the mean forecast by .08269 in all three rows. Only the last row underpredicts. Evaluating the five graded failures alone would give zero bias in **every** row by construction. This shows why the outcome mix matters. The decision to withhold a grade can depend entirely on recorded evidence. Whether an unobserved retrieval verdict or an unobserved later test outcome still predicts missingness conditional on recorded inputs is a separate question. A deterministic rule can leave no graded examples at all in a stratum even if all its triggers are observed.

### Immediate repeats

In a separate branch one minute after the assigned attempt, take the top entry of [scoreCandidates](../../packages/core/src/selector/score.ts), as `pickNext` does. A repeat means the target wins again as the next item, regardless of format. No probe outcome is available to the selector. Both items are taught, unrelated and worth one mark, with difficulty zero, ability mean 2 and uncertainty 0.5 as in the [selector fixture](../../packages/core/test/score.test.ts). Focus and speed multipliers are one. Include switch costs from the target. Hold ability fixed to isolate the FSRS change.

Cross rival memory ages of 0, 3 and 10 days (fresh, same age as the initial target and fading) with exams in 3, 21 and 90 days and 16 matched Thompson draws per cell. These use the horizons and cell size of [run 002](../evidence/simulator-run-002.md) for a new test grid. Use `seeded(mixSeed(days, age, draw))` for draws 0 through 15, restarting the generator for each branch in the same item order. [C37](../parameters.md#c37) v0 assumes no more reviews. v1 projects successful planned reviews.

| Projection | Flagged wrong guess, 144 contexts | Defer repeats | Again repeats | Expected Discount repeats |
| --- | --- | ---: | ---: | ---: |
| v0 | 48 repeat under both, 96 only under Defer | 144 | 48 | 144 − 96w |
| v1 | 2 repeat under both, 142 only under Again | 2 | 144 | 2 + 142w |

For rivals aged 0, 3 and 10 days respectively, the policies differ on 0, 48 and 48 of 48 picks in v0 and 48, 47 and 47 of 48 in v1. In v0 the 48 unchanged picks all face a fresh rival. The first draw with the three-day horizon scores the target at .165695 marks per minute after deferral and .012216 after Again. Both exceed the rival's .00000544. With the same input in v1 the target scores −.003764 and +.003417 respectively against .00000540. The choice flips. A score change need not displace another item, and assuming future reviews changes the comparison.

| Projection | All 42 cases × 144 contexts | Defer | Again | Expected Discount |
| --- | --- | ---: | ---: | ---: |
| v0 | Repeats / 6,048 | 4,123 | 3,643 | 4,123 − 480w |
| v1 | Repeats / 6,048 | 2,839 | 3,549 | 2,839 + 710w |
| v0 | Mean predicted minutes for next pick | 1.26004 | 1.37846 | 1.26004 + .11842w |
| v1 | Mean predicted minutes for next pick | 2.66023 | 2.20459 | 2.66023 − .45564w |

Each extra repeat displaces the sole rival. The minutes are the selector's cost estimates, including switching and expected feedback. No study time or subsequent learning was observed. Forecast and coverage results are exact over the fixtures. Picks depend on the finite draws, competitor and horizon. The 6,048 combinations reuse just 144 contexts per projection. They supply no learner-level confidence interval. The initial exposure was assigned and there is no stopping decision, adaptation of ability, accumulation of deferrals or full exam rollout. Repeat frequency alone cannot identify wasted study. This experiment cannot qualify a selector change under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md).

## Recommendation and limits of replay

- **B24.** Keep the proposed value and its “team judgement, unverified” status pending [#209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209). I would expand the evaluation field to require the same later unaided probes after graded **and** deferred reviews, coverage by format and reason, competing picks and expected time under both projections. Compare wrong guesses as Again and discounted lapses. Keep deferral as the reference because it avoids committing uncertain lapses before the guess signal has been validated. Its cost is missed reviews. No weight or policy has earned deployment.
- **ADR-0077.** Qualify its consequence about applying failures alone with the paired assisted comparison above. Retain its proposed status and keep [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) gated. Evidence for help, choice-only grading, timing and other forms of partial evidence remains separate in [#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331), [#338](https://github.com/Mosaic-Labs-Dev/vanilla/issues/338), [#296](https://github.com/Mosaic-Labs-Dev/vanilla/issues/296) and [#339](https://github.com/Mosaic-Labs-Dev/vanilla/issues/339).
- **Replay unavailable.** The [marker](../../packages/core/src/marking/result.ts) and [attempt schema](../../packages/core/migrations/0002_sessions_attempts_marks.sql) at the base revision do not supply the necessary per-item evidence. The [usual simulator](../../packages/sim/src/simulate.ts) grades binary answers and cannot recover these missing histories either. No external source below pairs all required fields with independent Synapse probes.

Once [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) and [#169](https://github.com/Mosaic-Labs-Dev/vanilla/issues/169) support it, replay one learner locally ([ADR-0006](../decisions/0006-per-student-data-only.md)). Freeze onset, model version, timing and ordering. Retain unknown flags, attempt-level evidence, help sequence, per-item verdict and reason for each deferral. Fit any candidate only on earlier sessions. Reserve later sessions for evaluation. Before each common direct unaided probe, predict correctness using ability and recall together ([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)). Report signed calibration error, Brier loss and paired differences by format, help, outcome, delay and flag origin. Count missing and ambiguous targets and include all eligible attempts in coverage. Assess uncertainty with blocks of sessions within the learner and show item-level sensitivity. Leave sparse strata unresolved.

Check competing scores, repeats, displacement and time only where the candidate set and randomness can be reproduced. Observed later accuracy reflects which questions were asked. Replay cannot reveal unasked answers, latent recall, or the learning paths that alternative picks would cause. Common independent probes and equal-time simulator rollouts are needed before interpreting differences as benefits.

## Evidence and access

All sources accessed 2026-12-16. Ratings apply to the stated use. External results were checked against the linked text or code and were not rerun. No source supplies a discount weight.

- **Mosaic Labs. Synapse (2026).** [Core](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5ef/packages/core/src), [simulator](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5ef/packages/sim/src) and [grade study](166-fsrs-grades.md), with the reproducible extension above. First-party technical evidence, no independent replication or human sample. **Strong** for the arithmetic and counterexamples on the specified fixtures, **none** for prevalence in learners. The current selector projects both successful and unsuccessful reviews of learned items. That does not guarantee an actual review will be graded.
- **Van Buuren, S. (2018).** [*Flexible Imputation of Missing Data*, 2nd ed., §1.2](https://github.com/stefvanbuuren/fimd/blob/368b7980c1800e3cce50a10504517cc00fbf8b0d/sec-MCAR.html#L505-L510) and [nonignorable missingness](https://github.com/stefvanbuuren/fimd/blob/368b7980c1800e3cce50a10504517cc00fbf8b0d/sec-nonignorable.html#L718-L724). Chapman & Hall/CRC. Methods textbook with public examples, no learner sample. The author contributes to imputation software. **Strong** for the conditional distinction between missing at random and missing not at random. Varying assumptions about unavailable outcomes tests sensitivity. These definitions alone cannot diagnose missingness in a tutoring log.
- **mingyuhuang-uiowa (2026).** [*Correcting Outcome-Dependent Selection Bias in Educational Data: Variance-Aware Control-Function Weighted Least Squares*, Studies I–III](https://github.com/mingyuhuang-uiowa/Variance-Aware-Control-Function-Weighted-Least-Squares/blob/2c299200b253ca4dede79da1ff5336456446d888/main.tex#L144-L170). Public unsigned manuscript, identified by repository owner. Venue, peer review and conflicts unverified. Synthetic and semi-synthetic comparisons plus a NELS:88 maths follow-up analysis with 14,213 outcomes among 27,394 students. The correction reduced some coefficient biases in simulation, but the semi-synthetic optimiser converged in only 49% of runs at the cap. On observed data the baseline maths coefficient shifted from .763 to .760 versus weighted least squares. Tables and assumptions are public. The exclusion restriction is unverified. **Weak** transfer from longitudinal regressions to item recall. A model-based correction can itself be sensitive to hidden heterogeneity.
- **National Tutoring Observatory (2026).** [*Causal Effects of AI Tutoring on Student Performance*, Eedi analysis repository](https://github.com/National-Tutoring-Observatory/CausalFramework_EDM26/tree/29519beac67b6352abc0f807bd93c0675bb05570), [sample](https://github.com/National-Tutoring-Observatory/CausalFramework_EDM26/blob/29519beac67b6352abc0f807bd93c0675bb05570/06_tables/sample_flow_table.tex) and [estimates](https://github.com/National-Tutoring-Observatory/CausalFramework_EDM26/blob/29519beac67b6352abc0f807bd93c0675bb05570/06_tables/ate_results_table.tex). Primary research artefact linked to a preprint. Publication status, participant ages and conflicts unverified. Observational maths analysis using knowledge tracing and adjustment for treatment selection, 96,206 attempts by 1,879 students. The table reports a positive next-problem estimate and a negative pre-intervention placebo estimate. The latter has no corrected significance star. Code and tables are available, cached models omitted. **Weak** for FSRS. Help could be associated with later gains, while selection into help could also distort a naive comparison. A request alone does not specify a lapse.
- **DMIRLAB-Group (2026).** [*Hint-Conditioned Knowledge Tracing: A Causal-Inspired View of Context-Dependent Hint Usage*, simulation notebook](https://github.com/DMIRLAB-Group/HCKT/blob/9268499df36ae1eefdae246ea0aa69092212226d/data/data_preprocessing.ipynb). Primary implementation. The [authors' repository](https://github.com/DMIRLAB-Group/HCKT/tree/9268499df36ae1eefdae246ea0aa69092212226d) lists IEEE ICDM 2026. Proceedings, peer review and conflicts unverified. Its generator example specifies 1,000 synthetic students and 100 questions. The code allows success with hints to carry either zero or positive learning gain depending on simulated behaviour. These effects are assumptions built into the generator. **Moderate** precedent for separating visible answers from hidden changes in a stress test, **none** for a real effect size.
- **Settles, B. & Meeder, B. (2016).** [*A Trainable Spaced Repetition Model for Language Learning*](https://github.com/duolingo/halflife-regression/blob/0041df0dcd436bf1b4aa7a17a020d9c670db70d8/settles.acl16.pdf), Proceedings of ACL 54, 1848–1858, Tables 2 and 4, §§4.1, 4.3–4.4. Peer-reviewed conference paper, Duolingo research on its own platform, learner ages unverified. On 12.9 million student-word traces the full and no-lexeme half-life models both report .128 mean absolute error. Yet a two-week randomised comparison with 3.3 million students reported +9.5% change in next-day return to practice with the no-lexeme variant. The earlier trial against Leitner reported −7.3% for the full model despite better historical prediction error. Historical modelling materials are public, live trials are platform-specific. **Moderate** evidence for measuring behavioural effects separately from predictive error. Return to practice differs from immediate item repeats and memory retention. This study predates FSRS-6.
