# Can marking confidence predict agreement with a human?

**Recommendation for [#164](https://github.com/Mosaic-Labs-Dev/vanilla/issues/164).** Compare stated confidence with consistency across repeated runs on independently marked rubric parts. Keep the free-text update weight in [C29](../parameters.md#c29) **unset**. When two markers agreed on a criterion, the published reference differed in **26.6–29.4%** of cases across three human pairs and **24.0–35.8%** across six commercial model pairs. The ranges overlap. These scores contain no paired confidence forecasts for testing calibration.

## What the public scores show

We recalculated exact matches using [Abdul-Fattah, Khoriba and Al-Atabany's released test outputs][release]. The test split holds out 17 undergraduate auditing questions with 30 responses each. For each of the 510 responses, the reference scores cover clarity, terminology and coverage from 0 to 2, and accuracy from 0 to 4. The total is their sum, with the final grade divided by two. The four criteria describe qualities of an answer. Synapse tracks a different [item of knowledge per part](../decisions/0039-per-item-marking.md), which limits transfer.

The [Zenodo dataset description][zenodo] identifies six original examiners and some constructed off-topic answers, according to the metadata check described below. These details could not be independently checked from the score files. Treat the reference as the original grade for each response. The files do not establish that a single examiner graded the entire set or that all 510 rows are natural student answers.

All four runs in the release's `commercial_zeroshot` directory and the three additional examiners (AE1–AE3) cover the same 510 IDs. Each cell below counts exact matches with the reference on the **total / all four criteria**. The full set includes 55 off-topic responses and 35 blanks. The last column restricts the on-topic subset to responses whose reference total was strictly between 0 and 10.

| Marker | All 510 | On-topic 420 | Intermediate total 332 |
| --- | ---: | ---: | ---: |
| GPT-4o | 157 / 145 | 77 / 65 | 45 / 33 |
| GPT-5.2 | 176 / 167 | 100 / 91 | 22 / 13 |
| Claude Opus 4.6 | 158 / 123 | 87 / 52 | 56 / 21 |
| Claude Sonnet 4 | 171 / 134 | 87 / 50 | 53 / 16 |
| Examiner AE1 | 144 / 114 | 85 / 55 | 41 / 11 |
| Examiner AE2 | 194 / 162 | 112 / 80 | 58 / 26 |
| Examiner AE3 | 193 / 166 | 112 / 85 | 52 / 25 |

For 35 answers, Claude Opus 4.6 matched the total despite giving different credit on individual criteria. Equal totals can hide opposite changes to two item estimates. Human disagreement also matters. Exact agreement penalises even small differences and depends on the number of possible scores. These counts establish neither a ranking of graders nor the correctness of any one examiner.

### How often does a pair agree but differ from the reference?

Take every pair within each group. Count the criterion scores where both markers gave the same score, then count how often that common score differed from the reference. For example, GPT-4o and Claude Opus 4.6 differed from the reference on 511 of their 1,467 agreements (34.8%), versus 249 of 1,038 (24.0%) for GPT-4o and GPT-5.2. The human pairs span 26.6–29.4%. Each pair agrees on a different subset of criterion scores. A low rate on a smaller subset can omit difficult cases. The commercial comparison includes all four zero-shot API runs and excludes separately tuned, few-shot and open-weight runs.

| Pair | Reference differs / pair agrees | Share | Share on intermediate totals |
| --- | ---: | ---: | ---: |
| AE1 and AE2 | 325 / 1,224 | 26.6% | 46.7% |
| AE1 and AE3 | 372 / 1,264 | 29.4% | 50.5% |
| AE2 and AE3 | 430 / 1,476 | 29.1% | 47.0% |
| GPT-4o and GPT-5.2 | 249 / 1,038 | 24.0% | 41.9% |
| GPT-4o and Opus 4.6 | 511 / 1,467 | 34.8% | 45.3% |
| GPT-4o and Sonnet 4 | 501 / 1,441 | 34.8% | 47.4% |
| GPT-5.2 and Opus 4.6 | 349 / 1,238 | 28.2% | 47.5% |
| GPT-5.2 and Sonnet 4 | 377 / 1,282 | 29.4% | 50.9% |
| Opus 4.6 and Sonnet 4 | 564 / 1,574 | 35.8% | 50.1% |

### Does a second opinion help identify reliable scores?

As one example, take GPT-4o as the first marker and Claude Opus 4.6 as a second opinion. Compare each criterion separately to the reference, giving every criterion equal weight. The last two columns report how often the first marker matched the reference, conditional on whether both models gave the same score.

| Response set | Models agreed | When they agreed | When they differed |
| --- | ---: | ---: | ---: |
| All | 1,467 / 2,040 | 956 / 1,467 (65.2%) | 244 / 573 (42.6%) |
| On-topic | 1,150 / 1,680 | 662 / 1,150 (57.6%) | 214 / 530 (40.4%) |
| Intermediate total | 911 / 1,328 | 498 / 911 (54.7%) | 199 / 417 (47.7%) |

The difference narrows on intermediate responses. The subsets use the reference labels, so a live marker cannot apply those filters. The comparison is exploratory. It tests agreement between two different models, leaving [repeatability within one model](https://github.com/Mosaic-Labs-Dev/vanilla/issues/243) unresolved. Parts of one response and responses to one question are related. Treat the counts as descriptive and avoid independent-trial claims. We did not run inference, access restricted answers or check the original grades against the text.

## How to test confidence in Synapse

[ADR-0043](../decisions/0043-scale-updates-by-marking-confidence.md) proposes this evaluation for [review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242). [#255](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255) tracks the missing measurements. The published comparisons below give mixed results on stated confidence versus consistency across runs. A signal can approximate the average agreement rate while doing little to distinguish reliable cases from difficult ones.

1. **Define the event before scoring.** For a discrete rubric, ask the marker for its probability that a blinded human applying the same rubric will award exactly the same part score. Keep the raw [supplied fraction](../../packages/core/src/marking/result.ts). With continuous credit and no defined scoring increments, report absolute and signed errors in the share earned. Leave exact-match confidence unverified until the rubric specifies comparable scores.
2. **Check a representative sample.** Include uncontested and contested responses, correct, wrong and partial marks. Blind reviewers to the model's mark and confidence. Record human disagreement before adjudication. Keep missing or malformed predictions in coverage counts. Assess agreement separately by model version, prompt, rubric and format. Keep [learner response time](../decisions/0014-confidence-signals.md) separate.
3. **Compare on unseen questions.** Use earlier reviewed answers from [the same learner](../decisions/0006-per-student-data-only.md) to estimate the observed agreement rate as a baseline. Evaluate later answers on questions excluded from fitting. Compare that baseline with stated confidence and the fraction of additional runs reproducing the first score, on the same held-out parts. Record inference cost and run settings. Fit any recalibration on earlier answers only. Compare mean squared error against the binary match indicator, then plot observed agreement against predicted confidence with counts. Check separately whether each signal ranks matches above mismatches. Report error and coverage together if some marks are deferred. Account for shared questions when estimating uncertainty. If support is sparse or the marker changes, keep the estimate unverified.
4. **Test the update separately.** Predicting an examiner match leaves the size and direction of a disagreement unknown. Compare candidate weights with unscaled updates and deferral by replaying each learner's history and predicting later, independently checked answers. Never multiply the [earned score](../../packages/core/src/model/irt.ts) by confidence. That would turn uncertain correct work into lower credit. Neither a fixed cutoff nor a scaling formula follows from this comparison.

## Reproduce the counts

Run the following with Python 3 and `openpyxl` 3.1.5 from the root of [the pinned public release][release]. It reads the published scores, question split and answer identifiers. The script prints each marker's total matches and complete rubric matches. For each pair it prints disagreements with the reference among shared scores, number of shared scores and their ratio. The counter keys indicate whether the markers agree and whether the first marker matches the reference.

```python
import csv
from collections import Counter
from itertools import combinations
from openpyxl import load_workbook

parts = ("Clarity", "Terminology", "Coverage", "Accuracy")

def scores(row, prefix):
    return tuple(int(row[prefix + p]) for p in parts)

def load(name):
    with open(f"results/commercial_zeroshot/{name}/test_results.csv") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len({r["student_id"] for r in rows}) == 510
    return {r["student_id"]: r for r in rows}

names = ("gpt-4o", "gpt-5_2", "claude_opus_4_6", "claude_sonnet_4_20250514")
a = load(names[0])
with open("data/splits.csv") as f:
    test = {r["question"] for r in csv.DictReader(f) if r["split"] == "test"}
assert Counter(i.split()[0] for i in a) == {q: 30 for q in test}
h = {i: scores(a[i], "Human_") for i in a}
models, examiners = {}, {}
for name in names:
    rows = load(name)
    assert a.keys() == rows.keys()
    assert all(h[i] == scores(rows[i], "Human_") for i in a)
    assert all(a[i]["Human_OffTopic"] == rows[i]["Human_OffTopic"] for i in a)
    models[name] = {i: scores(rows[i], "LLM_") for i in a}
for name in ("AE1", "AE2", "AE3"):
    book = load_workbook(f"results/human_benchmark/Test_Set_{name}.xlsx", read_only=True)
    rows = list(book["Test Set"].values)[1:]
    examiners[name] = {r[0]: tuple(r[1:5]) for r in rows}
    assert len(rows) == 510 and examiners[name].keys() == a.keys()

markers = {**models, **examiners}
for t in (h, *markers.values()):
    assert all(0 <= v <= m for row in t.values() for v, m in zip(row, (2, 2, 2, 4)))
print(Counter(r["Human_OffTopic"] for r in a.values()))
on_topic = [i for i in a if a[i]["Human_OffTopic"] == "On-Topic"]
for ids in (list(a), on_topic, [i for i in on_topic if 0 < sum(h[i]) < 10]):
    print(len(ids))
    for name, t in markers.items():
        print(name, sum(sum(t[i]) == sum(h[i]) for i in ids), sum(t[i] == h[i] for i in ids))
    for group in (models, examiners):
        for u, v in combinations(group, 2):
            x, y = group[u], group[v]
            counts = Counter((g == c, g == e) for i in ids for g, c, e in zip(x[i], y[i], h[i]))
            diff = counts[True, False]
            same = counts[True, True] + diff
            print(u, v, diff, same, f"{diff/same:.1%}", counts)
```

## Source assessment

**Access date for the public release, abstracts and review · 16 December 2026.** The [ACL Anthology records](https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2026.bea.xml#L296-L445) include both workshop abstracts. We checked the authors' abstracts. Full-text details below are attributed to the papers and the data record. The [first audit][review] and [follow-up audit][recheck] supplied the table readings, example checks and Zenodo metadata. Direct access to those PDFs and the Zenodo record was unavailable here. Those details remain independently **unverified**. Exact student ages, conflicts of interest, independent replication and review procedures remain unverified unless specified. The abstracts do not establish an update weight.

- **Strong for the published score comparisons, weak for transfer.** Kamal Muhammad Kamal Abdul-Fattah, Ghada Khoriba and Walid Al-Atabany (2026), [*Fine-Tuned Open-Weight LLM for Rubric-Based Short-Answer Grading*, v2.0][release]. Author software and results, GitHub, 6 November. The authors report 2,550 accounting answers across 85 questions with separate training, validation and test questions. We checked the public comparisons above against their split. The linked dataset is Kamal Muhammad Kamal Abdul-Fattah (2026), [*Automated Short-Answer Grading Dataset: 2,550 Answers to Auditing Questions from Undergraduate Accounting Courses, with Rubric Scores*](https://doi.org/10.5281/zenodo.18856922), Zenodo. Dataset citation and access limits come from the release. The underlying responses are restricted. Peer review is unverified.
- **Moderate for separating coarse and fine judgements.** Haotian Deng, Chris Farber, Jiyoon Lee and David Tang (2025), [*Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness*](https://arxiv.org/abs/2601.08843v1), arXiv preprint. Qwen 2.5-72B on SciEntsBank aligned less well on finer labels. Consensus-based deferral improved retained accuracy. The authors describe sensitivity to synonym substitutions. Some examples in [Appendix B](https://arxiv.org/pdf/2601.08843v1) change meaning or break grammar. The separate paraphrasing experiment in §4.4 reports negligible or slightly positive effects for this model on this dataset. That result does not establish robustness for other courses or graders. Measure coverage and robustness alongside accuracy. Response count and replication materials unverified.
- **Moderate for including stated confidence.** Robinson Ferrer, Damla Turgut, Zhongzhou Chen and Shashank Sonkar (2026), [*When Can We Trust LLM Graders? Calibrating Confidence for Automated Assessment*](https://arxiv.org/abs/2603.29559v1), arXiv preprint. Across seven models on RiceChem, SciEntsBank and Beetle, reported average expected calibration error was 0.166 for self-report and 0.229 for voting. Confidence concentrated at the high end. The [reported area under the ROC curve](https://arxiv.org/pdf/2603.29559v1), averaged by dataset, is 0.57–0.64 for self-report and 0.54–0.58 for voting. Lower calibration error can coexist with weak discrimination. These aggregate results leave individual rubrics untested. [Code](https://github.com/sonkar-lab/llm_grading_calibration) is available. Response counts and exact metric settings unverified.
- **Moderate for comparing several signals, weak for choosing a winner.** Longwei Cong, Sonja Hahn, Sebastian Gombert, Leon Camus, Hendrik Drachsler and Ulf Kroehne (2026), [*Confidence Estimation in Automatic Short Answer Grading with LLMs*](https://arxiv.org/abs/2605.00200v2), arXiv preprint. The authors compare verbalised, latent and consistency-based confidence. They report better selective grading when combining model signals with variation among semantically clustered responses. [Table 1](https://arxiv.org/pdf/2605.00200v2) favours consistency over stated confidence on Brier score and expected calibration error, but favours stated confidence on maximum calibration error and area under the ROC curve. Ferrer et al. found a different ordering for expected calibration error. Metric and dataset both matter. Dataset sizes, settings and replication materials unverified. Test both signals locally without pooling student answers.
- **Moderate for checking partial credit separately.** Abigail Gurin Schleifer, Moriah Ariely, Beata Beigman Klebanov, Asaf Salman and Giora Alexandron (2026), [*Quality-Conditioned Agreement in Automated Short Answer Scoring: Mid-Range Degradation and the Impact of Task-Specific Adaptation*](https://aclanthology.org/2026.bea-1.29/), BEA workshop proceedings, pp. 432–442. Three few-shot LLMs and a tuned encoder showed lower agreement in the middle of the scale across several hundred answers to two biology questions. Human agreement remained steadier. Two questions limit transfer. Exact sample and replication materials unverified.
- **Moderate for separating marker and question effects.** Longwei Cong, Sonja Hahn, Sebastian Gombert, Leon Camus, Hendrik Drachsler and Ulf Kroehne (2026), [*Estimating LLM Grading Ability and Response Difficulty in Automatic Short Answer Grading via Item Response Theory*](https://aclanthology.org/2026.bea-1.19/), BEA workshop proceedings, pp. 259–271. Across 17 open-weight models on SciEntsBank and Beetle, similar aggregate scores hid different declines as responses became harder to grade. Response count and replication materials unverified. Keep grading difficulty separate from a question's difficulty for the learner.
- **Weak for local automation, useful for the coverage comparison.** Pranav Raikote, Korbinian Randl, Ioanna Miliou, Athanasios Lakes and Panagiotis Papapetrou (2026), [*CHiL(L)Grader: Calibrated Human-in-the-Loop Short-Answer Grading*](https://arxiv.org/abs/2603.11957v1), arXiv preprint. The authors combine temperature scaling with selective grading and human review across three datasets. The paper reports SciEntsBank quadratic weighted kappa values of 0.436, 0.764, 0.410 and 0.715 on accepted responses in [Table 4](https://arxiv.org/pdf/2603.11957v1). Those values fall below the abstract's 0.80 benchmark. We therefore exclude its headline coverage claim from the recommendation. Response counts, subjects and replication materials unverified. A learner studying alone may lack a human marker for the remaining answers.

[release]: https://github.com/KamalEzzo/short-answer-grading-llm/tree/9f4f1c28ba99cf2f6e4be78a2fb50458e4c799b2
[review]: https://github.com/Mosaic-Labs-Dev/vanilla/pull/240#pullrequestreview-6363636316
[recheck]: https://github.com/Mosaic-Labs-Dev/vanilla/pull/240#pullrequestreview-6365682868
[zenodo]: https://zenodo.org/records/18856922
