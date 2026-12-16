# Can marking confidence predict agreement with a human?

**Recommendation for [#164](https://github.com/Mosaic-Labs-Dev/vanilla/issues/164).** Test the marker's stated confidence against independently scored rubric parts. Keep the free-text update weight in [C29](../parameters.md#c29) **unset**. In the public comparison below, two models gave the same criterion score 1,467 times. On 511 of those occasions the original examiner gave a different score. The score tables used here contain no per-part confidence forecasts.

## What the public scores show

We recalculated exact matches using [Abdul-Fattah, Khoriba and Al-Atabany's released test outputs][release]. The test split holds out 17 undergraduate auditing questions, each with 30 responses. For each of the 510 responses the original examiner scored clarity, terminology and coverage from 0 to 2, and accuracy from 0 to 4. The total is their sum, with the final grade divided by two. The four criteria describe qualities of an answer. Synapse instead tracks a different [item of knowledge per part](../decisions/0039-per-item-marking.md), so these figures cannot supply a default.

We used two published zero-shot runs. Three other examiners scored the same responses. Each cell below counts exact matches with the original examiner on the **total / all four criteria**. All 510 IDs matched across the five comparisons. The full set includes 55 off-topic responses and 35 blanks. The last column further restricts the on-topic subset to responses whose original total was strictly between 0 and 10.

| Marker | All 510 | On-topic 420 | Intermediate total 332 |
| --- | ---: | ---: | ---: |
| GPT-4o | 157 / 145 | 77 / 65 | 45 / 33 |
| Claude Opus 4.6 | 158 / 123 | 87 / 52 | 56 / 21 |
| Examiner AE1 | 144 / 114 | 85 / 55 | 41 / 11 |
| Examiner AE2 | 194 / 162 | 112 / 80 | 58 / 26 |
| Examiner AE3 | 193 / 166 | 112 / 85 | 52 / 25 |

The apparent one-answer advantage for Claude on totals reverses on complete rubrics. For 35 answers its total matched despite different credit on individual criteria. Equal totals can hide opposite changes to two item estimates. Human disagreement also matters. Exact agreement penalises even small differences and depends on the number of possible scores. These counts establish neither a ranking of graders nor the correctness of any one examiner.

### Does agreement between models help?

Treat GPT-4o as the first marker and Claude as a second opinion. Compare each criterion separately to the examiner, giving every criterion equal weight. The last two columns report how often the first marker matched the examiner, conditional on whether both models gave the same score.

| Response set | Models agreed | When they agreed | When they differed |
| --- | ---: | ---: | ---: |
| All | 1,467 / 2,040 | 956 / 1,467 (65.2%) | 244 / 573 (42.6%) |
| On-topic | 1,150 / 1,680 | 662 / 1,150 (57.6%) | 214 / 530 (40.4%) |
| Intermediate total | 911 / 1,328 | 498 / 911 (54.7%) | 199 / 417 (47.7%) |

The difference narrows on intermediate responses. The subsets use the examiner's labels, so a live marker cannot apply those filters. The comparison is exploratory. It tests agreement between two different models, leaving [repeatability within one model](https://github.com/Mosaic-Labs-Dev/vanilla/issues/243) unresolved. Parts of one response and responses to one question are related. Treat the counts as descriptive and avoid independent-trial claims. We did not run inference, access restricted answers or check the original grades against the text.

## How to test confidence in Synapse

[ADR-0043](../decisions/0043-scale-updates-by-marking-confidence.md) proposes this evaluation for [review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242).

1. **Define the event before scoring.** For a discrete rubric, ask the marker for its probability that a blinded human applying the same rubric will award exactly the same part score. Keep the raw [supplied fraction](../../packages/core/src/marking/result.ts). With continuous credit and no defined scoring increments, report absolute and signed errors in the share earned. Leave exact-match confidence unverified until the rubric specifies comparable scores.
2. **Check a representative sample.** Include uncontested and contested responses, correct, wrong and partial marks. Blind reviewers to the model's answer and confidence. Record human disagreement before adjudication. Keep missing or malformed predictions in coverage counts. Assess agreement separately by model version, prompt, rubric and format. Keep [learner response time](../decisions/0014-confidence-signals.md) separate.
3. **Compare on unseen questions.** Use earlier reviewed answers from [the same learner](../decisions/0006-per-student-data-only.md) to estimate the observed agreement rate as a baseline. Evaluate later answers on questions excluded from fitting. Compare that baseline with raw confidence and, where available, a calibrated estimate fitted only on earlier answers. Compare mean squared error against the binary match indicator, then plot observed agreement against predicted confidence with counts. Report error and coverage together if some marks are deferred. Account for shared questions when estimating uncertainty. If support is sparse or the marker changes, keep the estimate unverified.
4. **Test the update separately.** Predicting an examiner match leaves the size and direction of a disagreement unknown. Compare candidate weights with unscaled updates and deferral by replaying each learner's history and predicting later, independently checked answers. Never multiply the [earned score](../../packages/core/src/model/irt.ts) by confidence. That would turn uncertain correct work into lower credit. Neither a fixed cutoff nor a scaling formula follows from this comparison.

## Reproduce the counts

Run the following with Python 3 and `openpyxl` 3.1.5 from the root of [the pinned public release][release]. It reads the published scores, question split and answer identifiers. The first two outputs per marker are total matches and complete rubric matches. The counter keys indicate whether the two models agree and whether GPT-4o matches the examiner.

```python
import csv
from collections import Counter
from openpyxl import load_workbook

parts = ("Clarity", "Terminology", "Coverage", "Accuracy")
def scores(row, prefix):
    return tuple(int(row[prefix + p]) for p in parts)

def load(name):
    with open(f"results/commercial_zeroshot/{name}/test_results.csv") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len({r["student_id"] for r in rows}) == 510
    return {r["student_id"]: r for r in rows}

a, b = load("gpt-4o"), load("claude_opus_4_6")
assert a.keys() == b.keys()
with open("data/splits.csv") as f:
    test = {r["question"] for r in csv.DictReader(f) if r["split"] == "test"}
assert Counter(i.split()[0] for i in a) == {q: 30 for q in test}
h = {i: scores(a[i], "Human_") for i in a}
assert all(h[i] == scores(b[i], "Human_") for i in a)
x, y = [{i: scores(t[i], "LLM_") for i in a} for t in (a, b)]
examiners = []
for k in (1, 2, 3):
    book = load_workbook(f"results/human_benchmark/Test_Set_AE{k}.xlsx", read_only=True)
    rows = list(book["Test Set"].values)[1:]
    examiners.append({r[0]: tuple(r[1:5]) for r in rows})
    assert len(rows) == 510 and examiners[-1].keys() == a.keys()

for t in (h, x, y, *examiners):
    assert all(0 <= v <= m for row in t.values() for v, m in zip(row, (2, 2, 2, 4)))
print(Counter(r["Human_OffTopic"] for r in a.values()))
on_topic = [i for i in a if a[i]["Human_OffTopic"] == "On-Topic"]
for ids in (list(a), on_topic, [i for i in on_topic if 0 < sum(h[i]) < 10]):
    print(len(ids))
    for t in (x, y, *examiners):
        print(sum(sum(t[i]) == sum(h[i]) for i in ids), sum(t[i] == h[i] for i in ids))
    counts = Counter((g == c, g == e) for i in ids for g, c, e in zip(x[i], y[i], h[i]))
    print(counts)
```

## Source assessment

All sources below were checked on **16 December 2026**. The [ACL Anthology records](https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2026.bea.xml#L296-L445) include both workshop abstracts. For articles, the claims below are limited to the authors' abstracts. Exact student ages, conflicts of interest, independent replication and review procedures remain unverified unless specified. The abstracts do not establish an update weight.

- **Strong for the published score comparisons, weak for transfer.** Kamal Muhammad Kamal Abdul-Fattah, Ghada Khoriba and Walid Al-Atabany (2026), [*Fine-Tuned Open-Weight LLM for Rubric-Based Short-Answer Grading*, v2.0][release]. Author software and results, GitHub, 6 November. The authors report 2,550 accounting answers across 85 questions with separate training, validation and test questions. We checked the public comparisons above against their split. The linked dataset is Kamal Muhammad Kamal Abdul-Fattah (2026), [*Automated Short-Answer Grading Dataset: 2,550 Answers to Auditing Questions from Undergraduate Accounting Courses, with Rubric Scores*](https://doi.org/10.5281/zenodo.18856922), Zenodo. Dataset citation and access limits come from the release. The underlying responses are restricted. Peer review is unverified.
- **Moderate for separating coarse and fine judgements.** Haotian Deng, Chris Farber, Jiyoon Lee and David Tang (2025), [*Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness*](https://arxiv.org/abs/2601.08843v1), arXiv preprint. Qwen 2.5-72B on SciEntsBank aligned less well on finer labels. Consensus-based deferral improved retained accuracy. The authors also report sensitivity to synonyms. Measure coverage and robustness alongside accuracy. Response count and replication materials unverified.
- **Moderate for testing stated confidence first.** Robinson Ferrer, Damla Turgut, Zhongzhou Chen and Shashank Sonkar (2026), [*When Can We Trust LLM Graders? Calibrating Confidence for Automated Assessment*](https://arxiv.org/abs/2603.29559v1), arXiv preprint. Across seven models on RiceChem, SciEntsBank and Beetle, reported average expected calibration error was 0.166 for self-report and 0.229 for voting. Confidence concentrated at the high end. These aggregate errors leave individual rubrics untested. [Code](https://github.com/sonkar-lab/llm_grading_calibration) is available. Response counts and exact metric settings unverified.
- **Moderate for checking partial credit separately.** Abigail Gurin Schleifer, Moriah Ariely, Beata Beigman Klebanov, Asaf Salman and Giora Alexandron (2026), [*Quality-Conditioned Agreement in Automated Short Answer Scoring: Mid-Range Degradation and the Impact of Task-Specific Adaptation*](https://aclanthology.org/2026.bea-1.29/), BEA workshop proceedings, pp. 432–442. Three few-shot LLMs and a tuned encoder showed lower agreement in the middle of the scale across several hundred answers to two biology questions. Human agreement remained steadier. Two questions limit transfer. Exact sample and replication materials unverified.
- **Moderate for separating marker and question effects.** Longwei Cong, Sonja Hahn, Sebastian Gombert, Leon Camus, Hendrik Drachsler and Ulf Kroehne (2026), [*Estimating LLM Grading Ability and Response Difficulty in Automatic Short Answer Grading via Item Response Theory*](https://aclanthology.org/2026.bea-1.19/), BEA workshop proceedings, pp. 259–271. Across 17 open-weight models on SciEntsBank and Beetle, similar aggregate scores hid different declines as responses became harder to grade. Response count and replication materials unverified. Keep grading difficulty separate from a question's difficulty for the learner.
- **Weak for local automation, useful for the coverage comparison.** Pranav Raikote, Korbinian Randl, Ioanna Miliou, Athanasios Lakes and Panagiotis Papapetrou (2026), [*CHiL(L)Grader: Calibrated Human-in-the-Loop Short-Answer Grading*](https://arxiv.org/abs/2603.11957v1), arXiv preprint. With temperature scaling and human review across three datasets, the authors report automatic scoring of 35–65% of responses at quadratic weighted kappa of at least 0.80. This is a selected subset using an aggregate statistic. Response counts, subjects and replication materials unverified. A learner studying alone may lack a human marker for the remaining answers.

[release]: https://github.com/KamalEzzo/short-answer-grading-llm/tree/9f4f1c28ba99cf2f6e4be78a2fb50458e4c799b2
