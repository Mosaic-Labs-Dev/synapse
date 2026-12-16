# Can the same prerequisite influence an estimate and its score twice?

[Research question #314](https://github.com/Mosaic-Labs-Dev/vanilla/issues/314) for [#113](https://github.com/Mosaic-Labs-Dev/vanilla/issues/113). Exploratory controls only. Keep [ADR-0052](../decisions/0052-prerequisites-carry-value.md) unchanged. No extracted course map or held-out course papers were available for this comparison.

## Comparison specified before running

Use the [sharing pilot](306-ability-sharing.md) as the starting point. Hold the learner, practice opportunities, time budget and hidden paper rotation together across alternatives. Compare the default own-mark prerequisite product with the same score without that factor. Hold the direct credit for unlocking other items fixed. Separately vary the prior adjustment across the endpoints and midpoint of the C1 domain. Compare the default guardrail with no exclusion, keeping the random comparator unchanged.

Report the effect of each change within a matched setting. Count excluded items once per choice. Change the practice and exam mechanisms together. Agreement with a world built from the same product cannot validate it. Include ability-only and correlated recall alternatives and wrong links. Keep the held-out form hidden from every choice.

Use complete paper rotations for [paired uncertainty](../decisions/0101-simulator-intervals.md). Keep pilot size separate from confirmation. An adoption claim would require the [worthwhile gain](https://github.com/Mosaic-Labs-Dev/vanilla/issues/389), independent replication, real course inputs and the full [validation grid](../decisions/0055-simulate-before-shipping-selection-rules.md).

## Result

**Keep C1 unset. Keep A8 conditional on the model and C39 explicitly unverified.** No alternative beat the reference throughout the required settings. A small effect changes direction with the form, links and success model. The pilot cannot establish whether the prior double counts prerequisite evidence in learners. No change to the selector or successor to ADR-0052 follows.

## Reproduce the pilot

From the repository root with workspace dependencies installed, run

```sh
npm test -- packages/sim/test/prerequisite-controls.test.ts
node --conditions=development --import tsx packages/sim/src/prerequisite-report.ts
```

The [report](../../packages/sim/src/prerequisite-report.ts) emits one JSON record per setting. The [controls](../../packages/sim/src/prerequisite-controls.ts) and [tests](../../packages/sim/test/prerequisite-controls.test.ts) use [#306](../../packages/sim/src/sharing.ts) for hidden ability, direct links, prior shifts and paired summaries. Treat all fixture choices as stress tests. None estimates a learner parameter.

- Use the #306 `both` world (mean −1, student, topic and item scales 0.5, 0.5 and 0.8, loading 0.5 on the normalized parent residual sum). Keep ability fixed. In the first layout, each of four tips now requires both middle siblings. For wrong links, swap four of the twelve edges, from roots to middle items, in the tutor only. The assumed and true graphs here are AND only. [Extraction](../../packages/sim/src/course.ts) provides no OR groups. The wider simulator's wrong-prerequisite truth can introduce alternatives. This pilot cannot evaluate OR or overlapping routes.
- Start all twelve one-mark items taught with one good review the day before. Schedule six worded questions, as many as half the items, two per day on days 0–2. Use nine minutes at B3 and allow repeats. The exam falls on day 3, 21 or 90. Only the idle gap changes. Use the same 32 simulated learners across settings, paired by seed with common answer uniforms by slot and Thompson draws frozen by item before filtering. The alternating six-mark forms enter only after the last choice.
- For an item with ability chance `p` and FSRS recall `r`, **ability** uses only its own `p × r`. The hidden abilities already share variation. **Product** multiplies these chances for the item and its immediate parents. Any A8 inference in that world is **inconclusive by construction**. **Shared** multiplies their ability chances by their minimum recall, equivalent to one common retrieval threshold within that response. It retains the ability product, so it cannot independently validate that part of A8. Apply the same law in practice and on the exam.
- Reuse #306's mean first-answer shift from observed direct parents for an untested item. Sweep C1 over 0, 0.5 and 1 (bounds and midpoint). This is a model for [#347](https://github.com/Mosaic-Labs-Dev/vanilla/issues/347), pending comparison with #59. Keep C38 direct credit linked to the tutor graph. In the [selector](../../packages/core/src/selector/score.ts), switching off that credit still leaves A8 in own marks. Instead subtract the linked own term, then insert the unlinked own term using identical draws and times. Keep v0 projection and candidate order for ties.
- Compare C39 at the existing 0.05 guess and disabled. The guard uses sampled ability and current recall. [Random](../../packages/sim/src/policies.ts) always uses the reference guard and prior. Count each excluded item once per slot. Out of 2,304 opportunities per arm, guarded selector exclusions ranged from 163 to 238, random from 170 to 206 and unguarded zero. An exclusion need not change the winning choice.
- The selector projects a good review using current recall. The generated grade also depends on ability and, in two worlds, the parents. A miss updates the chosen item's ability and memory even if its prerequisite failed. The tutor knows the FSRS clock and grades. The experiment therefore mixes failure attribution and prior effects. It omits new teaching, extra study at longer horizons, pacing variation and the full ADR-0055 error grid.

## Marks and exclusions

Reference means C1 zero, A8 on and C39 on. Each mean is expected marks out of six on the assigned form. Δ compares that reference with removing A8 from own marks only. Compute each two-sided 95% t interval on 16 matched rotation means, two learners per rotation, following [#320](320-simulator-intervals.md). Display five decimals for replay. The same learners recur across rows.

| Truth | Links | Days | Reference | Random | Reference exclusions | A8 Δ [interval] |
| --- | --- | --- | --- | --- | --- | --- |
| product | correct | 3 | 0.81414 | 0.79875 | 178 | +0.01554 [-0.00128, +0.03235] |
| product | correct | 21 | 0.61292 | 0.59221 | 173 | +0.02689 [-0.00852, +0.06231] |
| product | correct | 90 | 0.47219 | 0.46732 | 169 | +0.01498 [-0.02168, +0.05165] |
| product | swapped | 3 | 0.81455 | 0.78353 | 183 | +0.01475 [+0.00335, +0.02616] |
| product | swapped | 21 | 0.61004 | 0.58595 | 176 | +0.01723 [-0.00751, +0.04197] |
| product | swapped | 90 | 0.48499 | 0.46303 | 172 | +0.02948 [+0.00455, +0.05441] |
| ability | correct | 3 | 1.65765 | 1.64275 | 172 | +0.00217 [-0.01412, +0.01847] |
| ability | correct | 21 | 1.33610 | 1.31597 | 173 | -0.00408 [-0.03764, +0.02949] |
| ability | correct | 90 | 1.08982 | 1.07588 | 169 | +0.00199 [-0.02813, +0.03212] |
| ability | swapped | 3 | 1.65127 | 1.64716 | 175 | -0.00965 [-0.01976, +0.00045] |
| ability | swapped | 21 | 1.33280 | 1.33458 | 174 | -0.01215 [-0.03742, +0.01313] |
| ability | swapped | 90 | 1.09894 | 1.08546 | 172 | +0.00696 [-0.01292, +0.02685] |
| shared | correct | 3 | 0.85041 | 0.83811 | 178 | +0.01289 [-0.00202, +0.02780] |
| shared | correct | 21 | 0.67888 | 0.65835 | 173 | +0.02572 [-0.00591, +0.05735] |
| shared | correct | 90 | 0.55348 | 0.54778 | 169 | +0.01812 [-0.01550, +0.05174] |
| shared | swapped | 3 | 0.85126 | 0.82523 | 183 | +0.01387 [+0.00272, +0.02503] |
| shared | swapped | 21 | 0.67582 | 0.65203 | 176 | +0.01683 [-0.00541, +0.03906] |
| shared | swapped | 90 | 0.56365 | 0.53821 | 172 | +0.02975 [+0.00712, +0.05237] |

Each of 18 settings has 12 selector arms and one random comparator, giving 7,488 simulated histories. For each contrast, keep one copy of each distinct comparison in each setting. Drop self-comparisons. For instance, count A8 on minus off once per C1 and guard combination. Interaction means that A8 difference at a nonzero C1 minus the same difference at zero.

| Contrast in marks | Range of means | Interval above zero | Includes zero | Below zero | Zero variance, no interval |
| --- | --- | --- | --- | --- | --- |
| Each other arm minus reference | −0.03798 to +0.01215 | 1 | 152 | 27 | 18 |
| Each selector minus random | −0.01719 to +0.03102 | 30 | 186 | 0 | 0 |
| A8 on minus off | −0.01527 to +0.03438 | 21 | 84 | 3 | 0 |
| Nonzero C1 minus zero | −0.00964 to +0.00677 | 0 | 139 | 5 | 0 |
| Interaction | −0.01304 to +0.01013 | 3 | 69 | 0 | 0 |
| Guard on minus off | −0.00266 to +0.00390 | 0 | 54 | 0 | 54 |

These are dependent, exploratory contrasts. They carry no adjustment for selecting among several candidates. Neither a zero observed variance nor an interval containing zero establishes equivalence. Use independent confirmation sized from a prespecified gain under [ADR-0101](../decisions/0101-simulator-intervals.md). Recheck the prior once implemented and use actual extracted maps, held-out forms and comparable learner probes before any adoption claim.

### Exploratory sensitivity checks

Recompute each A8 contrast by calling `reviewCourse` for learner indices 0 through 31. Substitute the average of both form scores for `forms[i % 2]`, leaving all choices intact. Apply `pairedRates` to the 32 paired differences. The sign changes in 14 of 108 comparisons. For correct links, ability only, day 21, C1 zero and the guard on, −0.00408 becomes +0.00404 [−0.01509, +0.02317]. Neither interval excludes zero.

For each guard comparison, compare the six picks in order for the same learner. With A8 on, the guard excludes 10,584 of 124,416 item opportunities but changes none of 1,728 sequences. With A8 off, it excludes 11,056 of 124,416 and changes 462 of 1,728 sequences. This fixture cannot tell whether the guard is safe on other maps.

## External evidence and contrary findings

### Which prerequisites are required?

Checked 16 December 2026. Neither the [Doignon & Falmagne (1985) article](https://doi.org/10.1016/S0020-7373(85)80031-6) nor the nominated [*Learning Spaces* chapter (2011)](https://doi.org/10.1007/978-3-642-01039-2_5) was accessible. The original treatment of alternatives and the chapter number are **unverified**. The following are author-hosted manuscripts. The authors worked for ALEKS. The papers share investigators and a platform. Ages and additional financial interests are unverified.

- C. Doble, J. Matayoshi, E. Cosyn, H. Uzun & A. Karami (2019), [*A data-based simulation study of reliability for an adaptive assessment based on knowledge space theory*, IJAIED 29, 258–282](https://doi.org/10.1007/s40593-019-00176-0), [appendix, p. 23, eq. 2](https://github.com/jmatayoshi/jmatayoshi.github.io/blob/2c0e00b8ce7e03934b94b7e428ff6f989786f6c0/publications/IJAIED2019_KST_reliability_preprint.pdf#page=23). Their mathematical restatement credits Falmagne & Doignon (2011). For every item in a knowledge state, the state must contain at least one whole minimal state containing that item. Each such set is a clause. Its members are jointly required for that route (AND), with alternative clauses (OR). The clause includes the item itself. Meeting its prerequisites alone does not guarantee mastery. **Strong** for the structural distinction, **none** for the probability product.
- E. Cosyn, H. Uzun, C. Doble & J. Matayoshi (2021), [*A practical perspective on knowledge space theory: ALEKS and its data*, J. Math. Psychol. 101, 102512](https://doi.org/10.1016/j.jmp.2021.102512), [pp. 30–31, Def. A.7](https://github.com/jmatayoshi/jmatayoshi.github.io/blob/2c0e00b8ce7e03934b94b7e428ff6f989786f6c0/publications/JMP2021_KST_ALEKS_preprint.pdf#page=30). The basic local independence model factors responses **given a knowledge state**. Independent forgetting across skills is a different assumption. [Page 18](https://github.com/jmatayoshi/jmatayoshi.github.io/blob/2c0e00b8ce7e03934b94b7e428ff6f989786f6c0/publications/JMP2021_KST_ALEKS_preprint.pdf#page=18) discusses three placement item profiles departing from the expected step pattern, conditional on accurate state classification. This challenges constant slip and guess assumptions. It does not test A8. **Moderate** for the limitation of that model.
- J. Matayoshi & H. Uzun (2022), [*Learning, forgetting, and the correlation of knowledge in knowledge space theory*, J. Math. Psychol. 109, 102674](https://doi.org/10.1016/j.jmp.2022.102674), [§3.3, pp. 35–40](https://github.com/jmatayoshi/jmatayoshi.github.io/blob/2c0e00b8ce7e03934b94b7e428ff6f989786f6c0/publications/JMP2022_knowledge_correlation_preprint.pdf#page=35). McGraw Hill ALEKS researchers compared conditional correct rates on a random extra question excluded from state assignment across 3,301,368 college placement assessments. They found few, small deviations from positive association in well-observed triples. Page 36 explains why assessing both ends with the same graph could guarantee apparent agreement. **Moderate** evidence for associations across placement assessments. Sparse combinations are excluded. Neither conditional forgetting within a learner nor the effect of teaching a prerequisite was measured.

For two prerequisite recall events, the joint success chance is the product plus the covariance of their indicators. The chance of either is the sum minus the joint. Positive covariance therefore raises AND and lowers OR relative to the independence calculation at fixed marginals. A common uniform draw gives the smaller recall probability for AND, the upper bound on joint recall. It is an extreme sensitivity case. No correlation default follows. Separately, multiplying by prerequisite readiness presumes own success is conditional on readiness. If the prior already predicts overall success, multiplying again may depress it twice. Sharing evidence alone does not prove double counting.

### Which open data have links?

- H.-S. Chang, H.-J. Hsu & K.-T. Chen (2015), *Junyi Academy Mathematics Practicing Log*, DataShop 1198, [exercise metadata mirror](https://github.com/yaskevich/junyi/blob/243806d512b56be1aebf8a0d487c9fb60ade67cf/junyi_Exercise_table.csv). Recounted using the [#350 edge definition](350-ability-correlation.md#public-comparison-from-metadata-alone). Of 738 targets in the 979 distinct non-self links with known endpoints, 184 have several prerequisites. No field distinguishes alternatives. The three radical exercises on lines 63, 501 and 513 form a directed cycle. No strict order could retain all three edges. **Moderate** for structure only.
- H. B. Truong (2026), [*What the relations of a prerequisite graph add to predicting failure on an untried exercise*](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/README.md#L1-L14), under review according to its public repository. For [85,233 held-out Junyi pairs from 25,827 learners](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/pairs.json#L28-L41), [reported AUC gains](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/r3_null_strata.json#L1-L202) over a graph-free baseline were 0.00495 for human links and 0.00272 on average over ten [random replacements matched by topic and popularity quartile](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/code/run_r3.py#L51-L83). **Weak** for this decision. The target is failure on the first attempt at a candidate prerequisite, not whether a skipped dependent could be started or what studying it would earn. Checked the code and outputs without learner records or refitting. Replacing edge targets can change degrees and coverage.
- Riiid (2020), [*EdNet* question schema](https://github.com/riiid/ednet/blob/27db572eeaf4455a1f6c029ba27e34f78bb49d73/README.md#L205-L217), lists bundles and tags. C. Wang et al. (2021), [*Temporal cross-effects in knowledge tracing*, WSDM, ASSISTments processing](https://github.com/THUwangcy/HawkesKT/blob/7785917b9afe2dfafe280cd7ea7f0f9cee110bbf/data/README.md#L5-L11), derives prerequisite scores from fitted parameters. Neither checked schema supplies an independent prerequisite graph. **Moderate** for coverage of these releases only.

A deterministic skip removes the very observations needed to estimate failure below C39. Log eligibility, exclusions and draws. Seek separate, comparable unaided probes on both sides of the guardrail within the same learner. Unsupported regions remain unknown. Those probes can evaluate prediction. To compare study value requires actual alternative choices and later outcomes at matched time.

For the Junyi recount, filter to distinct non-self edges with both names present in the exercise table. Count targets with more than one parent. Checked CSV SHA-256 `04a101898c0e7caf5d09f66f4498b1a87227a50837cb17cb726ce70dceb5b155`. We checked metadata and published summaries only. We did not estimate a personal threshold or access learner records.
