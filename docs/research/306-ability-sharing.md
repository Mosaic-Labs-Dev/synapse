# Can a first answer help predict an untested skill?

[Research #306](https://github.com/Mosaic-Labs-Dev/vanilla/issues/306) · [Decision #449](https://github.com/Mosaic-Labs-Dev/vanilla/issues/449) · 16 December 2026

**Keep B2, C1 and C21 unset.** A tutor that uses answers on related skills can appear to predict better simply because its starting guess was too optimistic. In the independent-skill control, sharing reduced first-answer log loss in 123 of 126 comparisons. When the simulated population started at the tutor's mean it helped in just 12. Neither control contained information about the next skill in earlier answers.

For example, the topic method gave losses of 0.67956 and 0.70242 respectively against 0.69315 with no sharing. Both used the midpoint multiplier, a topic change at the first edge only and correct links. When the tutor is too optimistic, borrowing from earlier failures can partly correct its starting mean. That does not identify topic dependence. Even with genuine shared effects, improving forecasts need not improve practice choices.

## What changes in the experiment

[ADR-0010](../decisions/0010-student-model-irt.md) requires a topic layer and prerequisite adjustments. [ADR-0024](../decisions/0024-local-background-propagation.md) limits background updates to nearby items. The controls below isolate their contributions in the simulator. They leave both commitments intact.

**T** takes other answers in the same topic. **D** takes direct prerequisites. **H** takes prerequisites exactly two steps upstream. H alone tests a second hop in isolation. The proposed [ADR-0025](../decisions/0025-propagation-decay-by-hops.md) allows a one- or two-hop limit and leaves decay open. For each earlier answer, calculate its [single-item posterior](../../packages/core/src/model/irt.ts) from the original A9 mean 0 and B1 SD 1.5, at C13 = 1. Use its shift from 0 once. Never pass on an inherited shift.

For each **untested** target, average the weighted shifts of the distinct eligible sources. T and D carry unit weight, H the reciprocal distance ½. If routes overlap, keep the larger weight once. Divide by the number of eligible sources, so a single H source still fades. Multiply this average by ½ or 1. No sources give zero shift. The multipliers are midpoint and endpoint stress cases on the [C1 domain](../../packages/core/tunables.yaml), with zero supplied by controls. This common scaling is a transparent proxy. It cannot fit a topic variance, optimise separate coefficients or establish a decay law.

Every untested SD stayed at B1 for every arm. After a first answer the item is never a target of another nudge. Thus the count of propagated updates onto already tested items is **zero by construction**. No estimated topic mean is shared between students.

## Two separate outcomes

1. **First answers.** Replay the same 12 unassisted binary responses in layer order for each method. Each forecast uses only earlier answers. No intervening lesson, guessing, response selection or exposure to future answers. Use the core expected probability integrated over uncertain ability, [natural-log loss](../../packages/sim/src/placement.ts) and a coarse calibration error. For forecasts below ½ and at or above ½ separately, sum predicted probability minus outcome. Add the absolute group sums and divide by the observation count. This can hide errors within each group.
2. **Practice.** Start again without the replay history. Use the same initial skills and item-specific uniform draws. Choose six distinct items with the [core scorer](../../packages/core/src/selector/score.ts) in mean, worded, v0 mode over equal-mark candidates. The remaining set shrinks after each answer. Tie order is randomised once per learner independently of the form. No lessons, switching, re-teaching costs, A8 factor or C38 credit. The tutor uses the three-day horizon from [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). All items have difficulty zero. At B3 worded time and unit speed every learner studies nine minutes.
3. **Scoring.** Two unseen forms cover complementary tracks in the chains, with one mark each on six skills. The selector cannot see the form. Score by summing true probabilities, without forgetting or prerequisite penalties. As in [the simulator's unlearned-item step](../../packages/sim/src/simulate.ts), a practised skill gains B9 × B22 for the format × (p + (1−p) × C62) logits, where p is its true initial probability. Divide each learner's expected marks by minutes before pairing. This narrow test omits the full simulator's memory and fatigue dynamics. It cannot justify shipping a selection rule.

### Example with both sources of dependence

The first edge crosses topics, the second stays within topic. The tutor knows the true graph. The multiplier is ½. The table gives the first-answer outcomes on 384 responses and the adaptive outcomes on 32 learners. Differences and exploratory 95% intervals are in expected exam marks per minute versus no sharing.

| Routes | Log loss | Calibration error | Marks/min | Difference | Paired interval |
| --- | ---: | ---: | ---: | ---: | --- |
| None | 0.693147 | 0.205729 | 0.218216 | +0.000000 | unavailable |
| T | 0.675299 | 0.184300 | 0.218330 | +0.000114 | -0.000388 to +0.000615 |
| D | 0.680672 | 0.187166 | 0.218598 | +0.000382 | -0.000338 to +0.001102 |
| H | 0.686648 | 0.201709 | 0.218498 | +0.000282 | -0.000176 to +0.000740 |
| TD | 0.675852 | 0.184476 | 0.218314 | +0.000097 | -0.000462 to +0.000657 |
| TH | 0.675081 | 0.185245 | 0.218530 | +0.000314 | -0.000317 to +0.000945 |
| DH | 0.681096 | 0.190423 | 0.218929 | +0.000713 | -0.000143 to +0.001569 |
| TDH | 0.675634 | 0.185421 | 0.218532 | +0.000315 | -0.000312 to +0.000943 |

For DH, the assigned-form difference is +0.000713. Scoring both forms for each learner gives −0.000019, with interval −0.000180 to +0.000142. Both intervals include zero. The direction alone is uninformative.

## Truth and controls

[The truth helper](../../packages/sim/src/sharing-truth.ts) implements the [#350 variance construction](350-ability-correlation.md#proposed-sensitivity-analysis-for-306). The reference follows [makeStudent](../../packages/sim/src/students.ts), mean −1 and independent normal student, topic and item deviations with SDs 0.5, 0.5 and 0.8 logits. Hold total variance at 1.14. The independent, student and topic controls put all of it into the named component. In the edges world the student SD stays 0.5, topic SD is zero and residual SD is √0.89. The both and perfect worlds keep the reference split. Centred versions change only the mean to zero.

Multiply the normalised sum of parent residuals by ρ. Add a fresh independent innovation scaled by √(1−ρ²). Coupling ρ is zero except in edges and both (½), centredBoth (½) and perfect (1). These are bounds and midpoint, without an empirical estimate. Perfect refers only to the residual on a chain. The true graph is fixed and acyclic. No cycles were sampled or skipped. A cyclic input fails explicitly. The chain and diamond tests check shared-ancestor variance.

Four parallel chains of three items give two tracks for each starting topic. Topics change at neither, the first or both links. Respectively 8, 4 or 0 of the eight direct links stay in topic. The tutor swaps the two tracks within each starting topic at neither, the first or both links. This changes 0, 4 or 8 parents while preserving degrees and topic pairs. Swapping twice restores all two-hop sources. When no edge crosses topics, T already contains the direct and two-hop sources. These cells repeat by design. Error rates are unverified stress cases pending [#288](https://github.com/Mosaic-Labs-Dev/vanilla/issues/288).

### Sensitivity across the grid

For each world, three topic layouts × three swap patterns × two multipliers × seven alternatives give 126 comparisons to the matching baseline. “Better” counts lower log loss. The remaining columns count paired rate intervals. No assigned-form interval was wholly negative. The final four columns repeat the comparisons after averaging both forms per learner. Counts are dependent, with repeated controls and no multiplicity adjustment.

| World | Better | Assigned + | Includes zero | Both + | Both − | Includes zero | Zero variance |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| independent | 123 | 0 | 126 | 0 | 0 | 126 | 0 |
| centred | 12 | 3 | 123 | 0 | 0 | 126 | 0 |
| student | 126 | 6 | 120 | 0 | 0 | 0 | 126 |
| topic | 126 | 8 | 118 | 2 | 1 | 123 | 0 |
| reference | 126 | 0 | 126 | 0 | 0 | 126 | 0 |
| edges | 126 | 0 | 126 | 0 | 12 | 114 | 0 |
| both | 126 | 6 | 120 | 0 | 0 | 126 | 0 |
| centredBoth | 26 | 7 | 119 | 0 | 10 | 116 | 0 |
| perfect | 126 | 9 | 117 | 0 | 0 | 126 | 0 |

**A check against false gains.** In the student-only world every item has the same true ability for that learner. Six assigned-form intervals were positive, representing two contrasts repeated across three layouts. Choosing more of the assigned form's skills by chance is sufficient. In the additional both-form check every method gains exactly the same amount for that learner. All 126 differences vanish. Across the full grid 39 assigned-form intervals were positive. Averaging both forms left two positive and 23 negative. These are exploratory diagnostics on reused draws.

Following [#320](320-simulator-intervals.md#the-unit-of-uncertainty), average paired differences over consecutive complete rotations of both forms. The pilot uses 16 rotations, taking the archived 16-pair comparison size as the number of independent blocks. Use the sample SD across blocks divided by √16 and the two-sided t multiplier at 15 degrees of freedom (2.13145 rounded). Zero variance gives no interval. The extra check compares practice gains averaged over both forms, which cancels identical pre-practice marks. Keep the same blocks. Neither the size nor the interval method is validated for release decisions. A near-zero gain in this small synthetic task can still matter over a different course.

### Reproduce

From the repository root on Node 24 with dependencies installed, run

```sh
npm test -- packages/sim/test/sharing-truth.test.ts packages/sim/test/sharing.test.ts
node --conditions=development --import tsx packages/sim/src/sharing-report.ts
```

[The report](../../packages/sim/src/sharing-report.ts) emits 1,296 JSON lines including baselines. Use world `both`, cross `first`, swap `none`, strength 0.5 for the example. Keep the paired seeds from [the experiment](../../packages/sim/src/sharing.ts), keyed by issue and student. The same streams recur across worlds. Predictions use each student's own history. The simulator's logistic response and tutor model share a functional form, making any favourable comparison conditional on that assumption.

## Graph measurements and sources

Access checked 16 December 2026. We used public metadata and local copies of open reports. No private learner records were analysed. Ages and conflicts of interest are unverified unless specified. The current [geometry extraction](../../packages/core/test/fixtures/geometry/README.md) has 0 of 1 edges within topic and the [circuits review fixture](../../packages/sim/test/sim.test.ts) 3 of 3, including an ambiguous link. Neither has two-hop paths. These are strong checks on fixtures alone. The [reported 449 of 577](https://github.com/Mosaic-Labs-Dev/vanilla/issues/350#issuecomment-7758738785) for Electronics B could not be independently recounted. A linked Labour Economics map was also unavailable.

**Moderate for structural overlap, none for ability transfer.** Haw-Shiuan Chang, Hwai-Jung Hsu and Kuan-Ta Chen (2015), [*Junyi Academy Mathematics Practicing Log*](https://pslcdatashop.web.cmu.edu/DatasetInfo?datasetId=1198), PSLC DataShop 1198. Recounted the public [exercise table mirror](https://github.com/yaskevich/junyi/blob/243806d512b56be1aebf8a0d487c9fb60ade67cf/junyi_Exercise_table.csv) with the checksum and [method of #350](350-ability-correlation.md#public-comparison-from-metadata-alone). This older online mathematics curriculum contains 835 distinct exercise names in 837 rows. The original repository download was unavailable. Among endpoints with usable labels, 821/977 direct edges and 818/1,237 shortest directed two-hop pairs share both area and topic.

A comparison holding the source fixed and matching target area and degrees still gives substantial overlap. Among direct pairs with matches, 732/875 shared a nested topic versus 11.23% averaged over their alternative pools. At distance two, 762/1,150 did versus 10.59%. This excludes 102 and 87 pairs without matches respectively. Alternatives can still have longer paths. Difficulty, curriculum order and prior exposure remain uncontrolled. These observations suggest a need to check duplicated information. They do not estimate how much an answer should move another skill.

To reproduce, append this to the Python recount from #350. Keep all distinct non-self edges for degrees. Give each retained pair one vote.

```python
from collections import Counter
valid = {k for k, v in groups.items() if not set(v) & {"", "N/A"}}
excluded = direct | two | {(b, a) for a, b in direct | two}
ind = Counter(b for a, b in direct)
out = Counter(a for a, b in direct)
def match(k):
    return groups[k][0], ind[k], out[k]
for pairs in (direct, two):
    actual, reference = [], []
    for a, b in pairs:
        if not {a, b} <= valid:
            continue
        pool = [d for d in valid if a != d and (a, d) not in excluded
                and match(d) == match(b)]
        if pool:
            actual.append(groups[a] == groups[b])
            reference.append(sum(groups[a] == groups[d] for d in pool) / len(pool))
    print(sum(actual), len(reference), sum(reference) / len(reference))
```

**Moderate for prediction on that platform, weak for this tutor.** Hai Bang Truong (2026), [*What the relations of a prerequisite graph add to predicting failure on an untried exercise*](https://github.com/Bangth2026/prereq-graph-untried-exercise/tree/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f), public benchmark v1.0.0, reported under review. Read the [pair counts](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/pairs.json) and [aggregate results](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/main_main.json). For 85,233 held-out Junyi pairs from 25,827 learners, adding directional summaries to a boosted model with topic and neighbour features increased AUC by 0.00089 at one hop and 0.00088 with two. Refitting on the filtered comparison gave 0.00188 and 0.00261 on 73,038 pairs. The ordering changes. Exposure is selective. There is no test here of a difference between these gains, a specific C21 or exam performance.

**Weak for real learners.** Richard Scheines, Elizabeth Silver and Ilya Goldin (2014), [*Discovering prerequisite relationships among knowledge components*](https://github.com/lizziesilver/lizziesilver.github.io/blob/a5d8b2ea9b87354238926e7940dfcacd7fcf7c2b/ScheinesSilverGoldin-EDM2014.pdf), EDM submission, pp. 4–7. The authors generated 100 parameter draws for each of six structural and measurement combinations with samples of 150 and 1,000 simulated students. With 150, impure measurement and binary data, reported adjacency recovery ranged from 74% to 89.5%. The coefficients 0.5–1.5 were supplied to the simulation. Recovering edges under a known measurement structure cannot calibrate C1. The paper identifies Pearson and CMU support and a Pearson affiliation.

**Weak for topics, useful alternative explanation.** J. R. S. dos Santos and J. A. A. Andrade (2026), [*Bayesian modeling of local item dependence in IRT testlet data using antedependence models*](https://github.com/silvadosjr/bayesian-testlet-antedependence/tree/f1c717bf2484aad0f8afee67ea164e1b34b65819), *Journal of Educational and Behavioral Statistics* per the author repository. The [Small Reading Test analysis](https://github.com/silvadosjr/bayesian-testlet-antedependence/blob/f1c717bf2484aad0f8afee67ea164e1b34b65819/Real%20Data%20Analysis/Small%20Reading%20Test/SmallReading_Analysis.R) compares independent and locally dependent probit models on six binary items in three pairs. The script recodes missing answers as zero. Sample size and reported fit are unverified. A shared passage can induce dependence without a lasting topic skill.

**Unverified original articles.** Bradley Efron and Carl Morris (1975), [*Data analysis using Stein's estimator and its generalizations*](https://doi.org/10.1080/01621459.1975.10479864), *JASA* 70(350), 311–319, and George Casella (1985), [*An introduction to empirical Bayes data analysis*](https://doi.org/10.1080/00031305.1985.10479400), *The American Statistician* 39(2), 83–87. Original access was denied. These are leads from [ADR-0011](../decisions/0011-uncertainty-tracking.md). No claim about their samples, effects or applicability determines a setting here.

## What would change the recommendation?

For [#59](https://github.com/Mosaic-Labs-Dev/vanilla/issues/59) compare a learner-wide intercept alone with an additional topic effect, estimated only from that learner's earlier answers. Hold out whole future skills and distinguish a lesson from an unassisted first answer. Evaluate topic shrinkage alongside B1. For [#109](https://github.com/Mosaic-Labs-Dev/vanilla/issues/109) compare distinct sources and paths against topic- and degree-matched non-neighbours. Retain the uncertainty restriction and avoid counting an inherited adjustment a second time.

For [#314](https://github.com/Mosaic-Labs-Dev/vanilla/issues/314) retain C1's full [0, 1] range under [#347](https://github.com/Mosaic-Labs-Dev/vanilla/issues/347). Run the prior, prerequisite scoring, credit and guardrail comparisons separately. Recheck after the implementation exists. No live change follows without held-out maps, independent seeds, error controls and the full set of student models and horizons. To withdraw this advice restore just the three proposed register rows and ADR-0025 text from 0afa790. Removing the study also requires removing its simulator modules, tests and index links. No learner data changes.
