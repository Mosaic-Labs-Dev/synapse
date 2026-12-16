# How much ability do related items share?

**Proposed research for [#350](https://github.com/Mosaic-Labs-Dev/vanilla/issues/350), 2026-12-16.** For a student starting a course, are abilities closer within a topic, and is there extra association at one or two prerequisite hops?

**No transferable estimate found.** On a public maths graph, 84% of classified direct links and 66% of classified two-hop pairs share a fine topic. Neighbour history improves first-failure prediction a little in one study, even against some controls for topic. The point estimates for adding two-hop features vary with which attempts count. Neither observation gives a latent correlation. Keep the spreads and coupling **unverified**. [#306](https://github.com/Mosaic-Labs-Dev/vanilla/issues/306) can test sensitivity without choosing a truth.

## What the simulator already assumes

In [makeStudent](../../packages/sim/src/students.ts), initial ability is a student level plus a shared topic deviation plus an independent item deviation. Call their SDs S, T and I. For distinct items, the implied correlations over repeated draws are as follows.

| What is held fixed | Same topic | Different topics |
| --- | --- | --- |
| Student level | T² / (T² + I²) | 0 |
| Student level and topic effects | 0 | 0 |
| Neither (across students) | (S² + T²) / (S² + T² + I²) | S² / (S² + T² + I²) |

Each shared random effect contributes its variance to covariance. Divide by the common marginal variance, provided it is positive. These correlations describe the model over repeated draws. One realised profile cannot establish them. With [the existing guesses](../evidence/simulator-run-001.md) S = T = 0.5, I = 0.8, the first row gives 25/89 within topic, and the last row gives 50/114 within and 25/114 between. **Residual correlation at either hop is zero** after conditioning on student and topic. Even so, sampling a direct link uniformly on Electronics B would give about 0.219 at fixed student level, entirely from topic overlap (449/577 × 25/89).

Condition on the graph and remove the one-logit root penalty for the wrong-prerequisites student. Its hidden extra links come from earlier items in the same topic. [A8](../parameters.md#a8) also couples exam outcomes through prerequisite chances. Neither mechanism supplies an edge coefficient for starting ability. A tutor with no topic layer can exploit edges as a proxy for topic. Even with a topic layer, noisy estimates and A8 can change the winning tutor settings.

## How often linked items share a topic

Inventory at [d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5efaceaa92d3dd15c31279a437fa4e7e73e6). Count each directed prerequisite → dependent once, including ambiguous links. For numeric review IDs use the first segment and the first two segments together. [The simulator](../../packages/sim/src/students.ts) draws by the first segment even though [the parser](../../packages/sim/src/course.ts) also reads heading labels.

| Source | Same topic | Same subtopic | What could be verified |
| --- | ---: | ---: | --- |
| Electronics B | 449/577 (77.8%) | 336/577 (58.2%) | [Issue measurement](https://github.com/Mosaic-Labs-Dev/vanilla/issues/350#issuecomment-7758738785) only. [Run 001](../evidence/simulator-run-001.md) confirms 521 items and 577 links. Private map unavailable for independent recount or two-hop analysis. |
| Labour Economics | unavailable | unavailable | [#350](https://github.com/Mosaic-Labs-Dev/vanilla/issues/350) reports no linked review map. [Extraction notes](../decisions/0050-extraction-pipeline.md) give no edge list. |
| [Measuring boxes](../../packages/core/test/fixtures/geometry/README.md) | 0/1 | 0/1 | Replayed synthetic extraction after merge and validation. The surviving link goes from rectangles / Area to cuboids / Volume. For these non-numeric IDs compare `topicId`, then `(topicId, subtopic)`. |
| [Circuits and diodes](../../packages/sim/test/sim.test.ts) | 3/3 | 3/3 | Parsed synthetic review text, five items, one ambiguous link. |

No other linked course output was available. Neither fixture has a directed path of length two. Their counts are **strong** checks of the fixtures only. The real-course shares remain **unverified** here. Do not combine these sources into a rate for new courses.

### Public comparison from metadata alone

In Junyi's exercise table, `area` groups `topic` values. Use area and the nested pair as rough analogues of the two levels. Include inactive exercises so the count describes the archived map. Keep this separate from a course extracted by Synapse.

| Directed pairs | Same area | Same (area, topic) | Unclassified pairs excluded |
| --- | ---: | ---: | ---: |
| Direct | 928/977 (95.0%) | 821/977 (84.0%) | 2 |
| Shortest directed distance two | 1,111/1,237 (89.8%) | 818/1,237 (66.1%) | 2 |
| All distinct ordered endpoints, including linked | 184,524/665,040 (27.7%) | 22,760/665,040 (3.4%) | 31,350 |

The all-pairs row shows the effect of group sizes alone. It ignores degree and assignment patterns. The graph contains a cycle. These counts describe the archived links before any cycle repair. A pair reached by several paths counts once. Only endpoint labels matter. The audit found 837 rows, 835 distinct names, 19 names without usable labels, 988 parent mentions, two self-links and seven repeated non-self edges. Duplicate names agree on grouping.

<details>
<summary>Reproduce the counts locally</summary>

From the repository root run `npm test -- packages/core/test/course-fixture.test.ts packages/sim/test/sim.test.ts`. The [geometry assertions](../../packages/core/test/course-fixture.test.ts) show the endpoints and topic IDs. Locate review text with `git grep -lE '^## Topic [0-9]+:|^\| \[[0-9]+\.[0-9]+\.[0-9]+\]'`. To recount a private map locally, replace the fixture path below with its review Markdown path. Reconcile parsed totals with the extraction report before relying on them. Keep files private and share only aggregate counts.

```sh
node --input-type=module - packages/sim/test/sim.test.ts <<'JS'
import { readFileSync } from 'node:fs'
import { parseReviewMap } from './packages/sim/src/course.ts'
const { items, links } = parseReviewMap(readFileSync(process.argv[2], 'utf8'))
const ids = new Set(items.map(i => i.id))
if (!ids.size || ids.size !== items.length) throw Error('Check item IDs')
const edges = new Set()
for (const { from, to } of links) {
  if (!ids.has(from) || !ids.has(to) || from === to) throw Error('Check links')
  edges.add(from + '>' + to)
}
console.log({ items: ids.size, rows: links.length, distinct: edges.size })
for (const depth of [1, 2]) {
  const key = id => id.split('.').slice(0, depth).join('.')
  const same = edge => new Set(edge.split('>').map(key)).size === 1
  console.log(depth, [...edges].filter(same).length, edges.size)
}
JS
```

For the Junyi CSV cited below, use the following Python 3 code on the local exercise table. SHA-256 of both copies was `04a101898c0e7caf5d09f66f4498b1a87227a50837cb17cb726ce70dceb5b155`.

```python
import csv
with open("junyi_Exercise_table.csv", encoding="utf-8-sig", newline="") as f:
    rows = list(csv.DictReader(f))
groups = {r["name"]: (r["area"], r["topic"]) for r in rows}
assert len(groups) == len({(r["name"], r["area"], r["topic"]) for r in rows})
raw = [(p.strip(), r["name"]) for r in rows for p in r["prerequisites"].split(",") if p.strip()]
direct = {(a, b) for a, b in raw if a != b}
two = {(a, d) for a, b in direct for c, d in direct if b == c and a != d} - direct
for pairs in (direct, two, ((a, b) for a in groups for b in groups if a != b)):
    total = known = coarse = fine = 0
    for a, b in pairs:
        total += 1
        x, y = groups[a], groups[b]
        if any(z in ("", "N/A") for z in x + y):
            continue
        known += 1
        coarse += x[0] == y[0]
        fine += x == y
    print(coarse, fine, known, total - known)
```

</details>

## Proposed sensitivity analysis for #306

These are **unverified stress ranges** derived from variance bounds and the existing scenario. No empirical range is established. Hold the [current scale](../../packages/core/tunables.yaml) at C13 = 1 and tutor B1 = 1.5 logits for the reference comparison. No external estimate is converted to this scale. If changing units from discrimination a to a′ (both positive), multiply every ability, difficulty and corresponding SD, including B1, by a/a′ to preserve [the response curve](../decisions/0071-ability-update-moment-matching.md). Changing only the tutor slope is a separate mismatch test ([#287](https://github.com/Mosaic-Labs-Dev/vanilla/issues/287)). Report B1 jointly with B2. A prior over the whole unobserved item differs from a residual prior conditional on a topic ([#286](https://github.com/Mosaic-Labs-Dev/vanilla/issues/286)).

1. **Vary the variance split.** With S fixed at the existing 0.5, let W = √(0.5² + 0.8²) = √0.89 logits. Sweep topic share q over [0, 1], using T = W√q and I = W√(1−q). Both SDs range from 0 to √0.89 jointly, covering no topics, equal variance, the existing split and pure topics. To vary student spread too, redistribute the full reference variance 1.14 across S², T² and I² in all nonnegative proportions. Vary the total separately when [#73](https://github.com/Mosaic-Labs-Dev/vanilla/issues/73) supplies other scales. These are sensitivity bounds conditional on a fixed variance budget. They place no upper bound on real variation.
2. **Pass only residual ability down the true graph.** Use a validated acyclic graph and topological order. Draw independent standard normal innovations Z, one per item, independent of student and topic. Give each root the basis vector vᵢ = eᵢ. For each other item form u by summing the vectors of distinct direct parents and dividing by the Euclidean norm of that sum. Set vᵢ = ρu + √(1−ρ²)eᵢ and use I(vᵢ · Z) for the item deviation. Add the student and own-topic terms once. Sweep ρ over [0, 1], the full nonnegative range from independent residuals through partial to perfect inheritance of the normalised parent aggregate. This equal-parent design tests positive alignment only. It models initial dependence, leaving learning transfer and AND/OR recall separate. Keep tutor and truth graphs distinct. Flag and skip cyclic truth draws, including any from hidden links, and report their frequency.
3. **Verify the construction.** Parents have zero weight on the fresh innovation. Hence each vᵢ has norm one and item variance stays I². For I > 0, residual correlation is the dot product of the two vectors. On a single-parent chain expect ρ and ρ² at one and two hops. On a diamond with one common root and two children feeding one sink, siblings correlate ρ², and root–sink correlation is 2ρ²/√(2+2ρ²). Normalising as if parents were independent would inflate variance here. When I = 0, the coupling is unidentifiable. When ρ = 0, recover the original law.
4. **Test against alternatives.** Compare no topic or edge dependence, topic alone (including the current split), edges alone and both together, plus a control that swaps targets while preserving topic pairs and degrees where acyclicity permits. Report actual changed links and any strata without swaps. Keep innovations, difficulty, student model and exam fixed across tutor arms. Contrast direct pairs, shortest directed two-hop pairs, shared-parent siblings and matched non-neighbours within and across topics. Match subtopic, difficulty, degree and prior exposure where possible. Report residual correlations from the generated truth separately from prediction on first answers, especially if a lesson intervenes. Vary edge errors independently. Keep the root penalty and A8 ablations separate ([#314](https://github.com/Mosaic-Labs-Dev/vanilla/issues/314)).

Any B2, C1 or C21 result is **inconclusive for a truth that builds in its own answer**. The sweep tests robustness under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). Leave all three values unset. Preserve uncertainty on untested items per [ADR-0038](../decisions/0038-untested-items-stay-uncertain.md).

A stronger empirical test would need independent graph labels, repeated questions per skill, calibrated difficulties and exposure histories before instruction. On suitable external evidence, compare topic-only and graph residual models on later, unseen responses with uncertainty clustered by learner. Within Synapse, evaluate predictions on one learner's own held-out answers only. Do not pool or learn a global edge weight ([ADR-0006](../decisions/0006-per-student-data-only.md), [ADR-0010](../decisions/0010-student-model-irt.md), [ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md)).

## Evidence audit

Read 2026-12-16. Ratings concern relevance to the proposed simulator. None gives a calibrated within-student item SD or residual edge coefficient for exam preparation. Sources below use published results, software documentation or map metadata. No models were fitted to learner records. Unless stated, exact ages and conflicts of interest were unavailable in the material checked.

### Does the graph add anything?

- **Moderate for graph structure, none for ability.** Haw-Shiuan Chang, Hwai-Jung Hsu & Kuan-Ta Chen (2015), [*Junyi Academy Mathematics Practicing Log*, PSLC DataShop 1198](https://pslcdatashop.web.cmu.edu/DatasetInfo?datasetId=1198), companion to [*Modeling Exercise Relationships in E-Learning: A Unified Approach*, EDM 2015](https://www.educationaldatamining.org/EDM2015/uploads/papers/paper_47.pdf). Checked the [release dictionary](https://github.com/bigdata-ustc/RCD/blob/178e6a9d1485265cbc5f2f5dc93ecbe5f3c28ef0/data/junyi/README.md) and [exercise table](https://github.com/yaskevich/junyi/blob/243806d512b56be1aebf8a0d487c9fb60ade67cf/junyi_Exercise_table.csv) and [second mirror](https://github.com/beiyueshangchen/ICLR/blob/27baeb48ec0681471034732421cd10e8ad57644a/data/junyi/junyi_Exercise_table.csv). The original download was unavailable. The dictionary distinguishes map parents from worker ratings and dates the release to January 2015 versus July 2014 for the paper's extract. Links in this older, mostly mathematical online curriculum may differ from links extracted for a single exam. Respect the release's non-commercial terms. [LearnSphere's workflow documentation](https://github.com/LearnSphere/WorkflowComponents/blob/49796cc075a819a1a06f87ff72cb37b3580e0819/README.md) (CMU and partners, 2016) describes infrastructure. Link availability is dataset-specific.
- **Moderate for predictive signal, weak for transfer.** Hai Bang Truong (2026), [*What the relations of a prerequisite graph add to predicting failure on an untried exercise*, code and benchmark v1.0.0](https://github.com/Bangth2026/prereq-graph-untried-exercise/tree/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f), reported under review at *International Journal of Artificial Intelligence in Education*. [Held-out set](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/pairs.json) of 85,233 Junyi pairs across 25,827 learners. [Boosted models](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/code/run_main.py) predict failure on the first attempt at a candidate prerequisite. In the [null comparison](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/r3_null_strata.json) human-graph features add 0.00495 AUC over the graph-free core. [Replacing edge targets within topic and popularity quartile](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/code/run_r3.py) retains 0.00272 on average over ten draws. The first matched draw gives an original-minus-randomised difference of 0.00166 ([95% learner bootstrap](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/code/evallib.py) 0.00108–0.00234 with fits held fixed). This interval excludes variation across graphs and refits. Rewiring can change degree and coverage too.

  In the [main results](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/results/main_main.json), adding [directional summaries](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/code/features.py) to a model **already using** topic and neighbour history adds 0.00089 AUC for one hop versus 0.00088 for one plus two (`strong_ns1`, `strong_ns2`). On 73,038 unflagged test pairs with refitting these become 0.00188 and 0.00261. No direct significance claim for their difference. The release flags suggested exercises, so exposure is selective. This is one platform, one graph combining map and crowd relations, and often substantial intervening practice. The [null outputs](https://github.com/Bangth2026/prereq-graph-untried-exercise/blob/35ca72b6ffb3c9d77a19d95aa8282d184ee2fa0f/README.md) were recovered by the author from a partial run log. Checked code and aggregate outputs only.
- **Moderate for annotation limits.** Hanqi Zhou, Robert Bamler, Charley M. Wu & Álvaro Tejero-Cantero (2024), [*Predictive, scalable and interpretable knowledge tracing on structured domains*](https://github.com/zhouhq10/zhouhq10.github.io/blob/680a656f5187d47155052be94a617a609075977e/files/papers/zhou2024predictive.pdf), [ICLR](https://openreview.net/forum?id=NgaLU2fP5D), peer-reviewed, publicly funded, [code](https://github.com/mlcolab/psi-kt). Hierarchical state-space modelling of online pre-college maths. Table 7 lists 46,674 Assist12, 1,709 Assist17 and 247,606 Junyi15 learners before filtering. Only Junyi supplies human graph labels in this comparison. Check Tables 5 and 15 against §4.3.2. Expert-edge Jaccard improves to 0.0019 versus 0.0015, but crowd prerequisite negative log likelihood is worse (4.11 versus 3.03, lower preferred). Appendices A.3.2 and A.7.1 give different expert counts (553 and 837). Do not substitute either count for the CSV. Consecutive-answer associations cannot separate selection, instruction and starting ability.
- **Weak for real learners.** Richard Scheines, Elizabeth Silver & Ilya Goldin (2014), *Discovering prerequisite relationships among knowledge components*, EDM [poster](https://github.com/lizziesilver/lizziesilver.github.io/blob/a5d8b2ea9b87354238926e7940dfcacd7fcf7c2b/ScheinesSilverGoldin-EDM2014-poster.pdf) and [original submission](https://github.com/lizziesilver/lizziesilver.github.io/blob/a5d8b2ea9b87354238926e7940dfcacd7fcf7c2b/ScheinesSilverGoldin-EDM2014.pdf), pp. 4–7. Pearson and CMU support, one Pearson author. Simulated structural models with a known item-to-skill matrix, 100 draws per generating model, 150 or 1,000 simulated students. The authors measure graph recovery. Coefficients 0.5–1.5 are **inputs** to simulation. No empirical student effect size found in these versions.

### What else can inform the model?

- **Weak for scale.** Rémi Thériault (2025), [*lavaanExtra* 0.2.2.5, CFA example](https://github.com/rempsyc/lavaanExtra/blob/1019774eed779ae66df1144063d87d6a189083f9/README.md), [software paper](https://doi.org/10.21105/joss.05701). Public maximum-likelihood factor analysis of [K. Holzinger & F. Swineford (1939), *A study in factor analysis: The stability of a bifactor solution*, Supplementary Educational Monograph 48, University of Chicago Press](https://github.com/yrosseel/lavaan/blob/302c338a7c4b78ea3351e6758d99bbb466760e62/man/HolzingerSwineford1939.Rd), 301 pupils in grades 7–8 at two schools. Standardised visual–textual, visual–speed and textual–speed correlations are 0.459, 0.471 and 0.283. These are historical, broad between-person factors with three tests each. Even if domain abilities were exactly student plus independent equal-variance topic effects, a cross-domain correlation r would identify only T/S = √((1−r)/r), leaving I and the logit scale unknown.
- **Moderate caution on subscores.** Clievins Selva & Jörg-Henrik Heine (2026), [*Enhancing precision in PISA's 2022 creative thinking assessment: Toward aim-directed item- and factor-level analyses*](https://doi.org/10.1002/jocb.70115), *Journal of Creative Behavior* 60(2), e70115, [author text §3.4](https://github.com/selvastics/pub_selva-heine2026/blob/9252c81d820fd3d4eee552b2c45c895f6276dc59/README.md). Journal methods study, no conflicts declared. The authors report 144,038 students assigned creative-thinking items, each with 10–15 of 32. Reported standardised association with academic domains changes from about 0.73 to 0.17 using estimates without cross-domain conditioning. Low reliability also attenuates the latter. These regression coefficients illustrate dependence on scoring assumptions. They cannot calibrate T.
- **Weak for topic effects.** J. R. S. dos Santos & J. A. A. Andrade (2026), [*Bayesian modeling of local item dependence in IRT testlet data using antedependence models*](https://github.com/silvadosjr/bayesian-testlet-antedependence/tree/f1c717bf2484aad0f8afee67ea164e1b34b65819), *Journal of Educational and Behavioral Statistics* per author repository. Checked the released Small Reading Test script, six items in three pairs, respondent count unverified. The probit model estimates within-bundle residual dependence. Shared reading stimuli are a different source of covariance from persistent topic ability. No topic or prerequisite spread inferred.
- **Moderate for schema only.** Chenyang Wang, Weizhi Ma, Min Zhang, Chuancheng Lv, Fengyuan Wan, Huijie Lin, Taoran Tang, Yiqun Liu & Shaoping Ma (2021), [*Temporal cross-effects in knowledge tracing*, WSDM](https://doi.org/10.1145/3437963.3441802). The [authors' ASSISTments preprocessing](https://github.com/THUwangcy/HawkesKT/blob/7785917b9afe2dfafe280cd7ea7f0f9cee110bbf/data/Preprocess.ipynb) retains user, problem and skill IDs (3,678 users in 2009–10, 25,266 in 2012–13 after filters). No supplied prerequisite links in these processed school maths logs. The [method](https://github.com/THUwangcy/HawkesKT/blob/7785917b9afe2dfafe280cd7ea7f0f9cee110bbf/data/README.md) derives scores from fitted parameters.
- **Moderate for schema only.** Riiid (2020), [*EdNet*, public release documentation](https://github.com/riiid/ednet/blob/27db572eeaf4455a1f6c029ba27e34f78bb49d73/README.md), reports 784,309 Santa learners and 293 skill tags in a Korean tutoring service. Provider documentation lists question tags and bundles without a prerequisite relation. These checks cover only the named releases.
- **None, unverified lead.** S. Sinharay, G. Puhan & S. Haberman (2011), [*An NCME instructional module on subscores*](https://www.ets.org/research/policy_research_reports/publications/article/2011/jcyp.html), *Educational Measurement: Issues and Practice* 30(3), 29–40, cited in #350. Full text unavailable here. No result attributed.
