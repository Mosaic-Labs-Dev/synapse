# Will the same marker give the same part score twice?

**Keep the [fixed rubric](../parameters.md#c5) and [one part per item](../decisions/0039-per-item-marking.md).**
The rubric defines the criteria. Repeatability of the scores in Synapse is **unverified**
([#243](https://github.com/Mosaic-Labs-Dev/vanilla/issues/243)).
An essay experiment found different scores on repeat runs. In a separate study of
report quality, one configuration reproduced every criterion score while three
others varied. Repeat scores from the [proposed marker][marker] are still needed.
See the [offline check](#offline-check-for-104) and [recount](#reproduce-the-paired-counts).

## A repeated essay-scoring experiment

Abdelrahman Mohsen (2026), [*Rubric-Aware LLM Essay Scoring: An Experimental Study*][study].
Public technical report and software on GitHub, 15 December. Accessed 16 December 2026.
**Weak for transfer.** One model and one dataset. Independent replication,
peer review, learner ages and conflicts of interest are unverified. ELLIPSE measures aspects
of English writing quality, unlike a set of distinct items of knowledge.

- **Setup.** Two runs on the same 782 held-out essays, six criteria scored in half-point
  steps from 1 to 5. Each pair uses the same rubric condition. The
  [inference notebook][notebook] builds each request from the essay and condition.
  It specifies Qwen2.5-7B-Instruct in 4-bit NF4, temperature 0.7, top-p 0.95,
  and varies the seed by repeat and attempt. This tests fresh draws under a sampling
  policy. It leaves fixed-seed replay open. The notebook warns of earlier batch-level
  seeding. The exact model revision and seed procedure behind the saved runs are unverified.
- **Result.** The full-rubric [repeat table][repeat] gives quadratic weighted kappa
  of 0.463 for cohesion, 0.587 for syntax, 0.490 for vocabulary, 0.470 for phraseology,
  0.485 for grammar and 0.470 for conventions. Every criterion shows some disagreement.
  [Kappa][qwk] compares observed squared differences with those expected from the
  marginal score distributions. Its complement cannot tell us the fraction of marks
  that changed. The mean across criteria was 0.494 with full descriptors and 0.531
  with names alone. More detail did not guarantee higher repeat agreement here.
  These conditions have different prompts and potentially different score
  distributions. The [comparison with human scores][summary] uses predictions
  aggregated across runs.
- **Exclusions.** The [summary][summary] reports 782 of 782 successful essays in
  each full-rubric checkpoint. The notebook allows three attempts and drops essays
  missing any score in either run for the repeat table. The [reproduction script][pairs]
  filters per criterion instead. The published table lacks paired counts. Final success
  counts leave the initial failure rate and the effect of retries unknown. Only code
  and aggregates were checked here. The [original dataset requires separate access][access].
  No learner records or checkpoints were used.

[study]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/tree/52be68bc7e528846c1661180f101349ef850829b
[notebook]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/blob/52be68bc7e528846c1661180f101349ef850829b/notebooks/01_experiment_and_inference.ipynb
[repeat]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/blob/52be68bc7e528846c1661180f101349ef850829b/results/tables/repeat_consistency_qwk.csv
[qwk]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/blob/52be68bc7e528846c1661180f101349ef850829b/reproduce_results.py#L110-L121
[summary]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/blob/52be68bc7e528846c1661180f101349ef850829b/results/reports/results_summary.json
[pairs]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/blob/52be68bc7e528846c1661180f101349ef850829b/reproduce_results.py#L325-L333
[access]: https://github.com/Eng-Abdelrahman-Mohsen/essay_scoring_rq1/blob/52be68bc7e528846c1661180f101349ef850829b/REPRODUCIBILITY.md

## Recount on a different kind of free text

Jei Youn Park, Suji Lee, Yongsik Sim and Youho Myong (2026), [*Reproducibility of large language models as judges of radiology report quality*][park].
The [release metadata][meta] links [Digital Health](https://doi.org/10.1177/20552076261517076).
Checked the public supplement, including the [October corrections][errata], on
16 December 2026. Article text, publication status, peer review, conflicts and
independent replication unverified. **Strong for the counts in the corrected file,
weak for transfer** from a constructed set of reports to teaching or partial credit.

The authors started with 100 chest radiograph reports. They report that 58 texts
changed under their edits and 42 stayed unchanged. **Within** each report ID the
[runner][runner] repeats the same text, system instruction, [v1 prompt][prompt] and
five integer ratings from 1 to 5. The fifth is a separate overall judgement.
We compared every unordered pair of runs **within each model and report** using
the [corrected score table][scores]. Ten runs give 45 pairs per report. In the
main repeat condition (the study's C1), all 4,000 calls have valid scores.

| Logged model | Temperature and top-p sent | Different scores on the four criteria / 18,000 | Different overall / 4,500 | Same overall but a criterion changed / 4,500 |
| --- | --- | ---: | ---: | ---: |
| claude-opus-4-8 | Both omitted | 1,095 | 341 | 607 |
| gpt-5.5-2026-04-23 | Both omitted | 3,239 | 667 | 1,737 |
| gemini-2.5-pro | 0 and 1 | 3,955 | 1,054 | 1,300 |
| Qwen/Qwen3.5-27B | 0 and 1 | 0 | 0 | 0 |

The overall counts agree with the authors' [pair differences][diff]. Our
criterion column counts each changed criterion once per pair. The last column
counts a pair once even if several criteria changed. The [configuration][cfg]
lists temperature zero for this condition, but the [client][client] omits both
sampling settings for Claude and GPT. No decoding seed is sent. The runner uses
a different cache key for each repeat. All rows show cache hits because the
authors rebuilt the table from cached results after a mock file was deposited
in error. The raw replies and exact backend versions behind aliases remain
unverified. Dates span 23–30 June 2026, and the self-hosted Qwen runs here
share a date. Model, date and serving environment differ. Pairs share runs and reports.
The counts describe this release and cannot rank models or isolate the cause of variation.

**Effect of exclusions.** The study's temperature experiment (C2) is separate.
Pairing only within a setting, Qwen's four criterion ratings differed on
0, 5,305 and 8,574 of 18,000 comparisons at temperatures 0, 0.3 and 0.7 respectively.
At temperature 1, five of 1,000 calls failed parsing, each on a different
report. The authors report misspelled keys and no retry for malformed replies.
Each failure removes nine run pairs and hence 36 criterion comparisons.

- Keeping all valid pairs gives **9,694 / 17,820** differences (54.40%).
- Dropping all five affected reports gives **9,299 / 17,100** (54.38%).
- The missing 180 comparisons could contribute anywhere from zero to 180
  differences for a conservative bound of **53.86–54.86%** on the full set.
  Record these as missing. A score of zero would imply a judgement.

## Offline check for #104

[Issue #104](https://github.com/Mosaic-Labs-Dev/vanilla/issues/104) covers the
marker. This plan tests how often a fresh assessment changes a part score.
No model was run and no learner answers were collected for this note.

1. **Start with licensed cases.** Use the [MIT-licensed][mit] synthetic rectangle
   question and rubric in [#268's test][fixture]. Score each of `3 × 4 = 10 m`,
   `3 × 4 = 12 square metres` and a synthetic wrong answer `3 + 4 = 7 m`
   separately. Include the disputed unit example regardless of its first score.
   These illustrate partial, full and wrong work. Scripted marks in the test
   check how the marker handles replies. Ask reviewers to score each part
   independently, blind to the model and each other. Record disagreements before
   adjudication. Use the human labels to group cases and retain ambiguous cases.
   Add licensed synthetic examples across questions before generalising.
   Never pool learner records
   ([ADR-0006](../decisions/0006-per-student-data-only.md)).
2. **Freeze the request.** Use [the pinned marker][marker] with a local offline
   client. Record model and weights revision, tokenizer, chat template, runtime,
   hardware, precision, temperature, top-p, other decoding settings, seed policy,
   token limit, run order and request hash. Preserve the system message, prompt,
   ordered rubric, answer bytes and output instructions. Set a repeat count and
   budget before scoring. Make fresh calls with no prior verdict or answer cache. Compare
   fixed-seed replay separately from fresh draws with a recorded seed schedule.
   Split by configuration. Flag unknown or drifting settings.
3. **Track failures before scoring.** Count preflight rejections such as blank
   answers separately. Record missing calls, invalid JSON, duplicate keys
   ([#337](https://github.com/Mosaic-Labs-Dev/vanilla/issues/337)), missing or
   duplicated items, out-of-range values and invalid feedback. Check duplicate
   keys before ordinary JSON parsing can discard them. The [validator][validator]
   checks structure and ranges. A [correction][retry] adds messages. Compare
   first attempts as the unchanged-input test. Separately report final results
   under the same retry policy, including recovered and exhausted cases and cost.
4. **Measure part changes.** For every question, answer and item ID, compare
   each unordered pair of valid runs. Report differing scores / valid pairs,
   mean absolute change in earned share and a score transition table for
   discrete rubrics. Preserve unrounded fractions. Compare zero, partial and
   full credit strata and count equal totals with changed parts. Report planned
   pairs `R × (R − 1) / 2` for R runs, valid pairs by the same formula and
   exclusions by reason. Exclude the whole reply if any part fails validation.
   Report missing where no valid pairs remain. Compare with the subset of fully
   observed cases. Pairs share runs and parts share a question. Resample whole
   questions for uncertainty once there are enough.
5. **Test wording separately.** Only compare paraphrases after reviewers confirm
   matching meaning, grammatical acceptability and unchanged reference marks.
   Report their changes against the unchanged-input comparison on the same cases.

## What remains open

- **Human agreement.** A repeated error is stable. A new assessor is a
  different experiment. [#240's comparison][human] pairs different models
  or examiners on the same answers. It provides no repeat count for C5.
- **Confidence.** [#242](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242)
  reviews how to test whether a forecast predicts a human mark.
  [#255](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255) needs held-out
  scores and forecasts. On discrete rubrics, compare a first mark's stated
  confidence and the share of additional runs reproducing it against independent
  human judgements. For continuous scores report error sizes until a comparable
  scoring increment is defined.
- **Updates.** Keep [C29](../parameters.md#c29) unset. Even calibrated agreement
  needs a separate test of later predictions before [ADR-0043](../decisions/0043-scale-updates-by-marking-confidence.md)'s
  proposed weighting could be justified. No repeat count, threshold or multiplier
  follows from these studies.

[mit]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/2ac8b50faf6bc8a9cd8cc11b7d0ccef9d2859d95/LICENSE
[fixture]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/2ac8b50faf6bc8a9cd8cc11b7d0ccef9d2859d95/packages/core/test/free-text.test.ts
[marker]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/2ac8b50faf6bc8a9cd8cc11b7d0ccef9d2859d95/packages/core/src/marking/free-text.ts
[validator]: ../../packages/core/src/marking/result.ts
[retry]: ../../packages/core/src/llm/json.ts
[human]: https://github.com/Mosaic-Labs-Dev/vanilla/blob/a2943bc/docs/research/164-marking-agreement.md

## Which question does each study answer?

Search scope on 16 December 2026 included ACL Anthology records, public GitHub
releases and the citations in [#240][human]. Terms included repeatability,
repeated grading, test–retest and intra-rater agreement. For the papers below,
only abstracts or software were checked. Full texts, review procedures,
exact sample sizes, participant ages, conflicts and independent replications
remain unverified.

- **Moderate for separating repeatability from human agreement.** Lui Yoshida
  (2025), [*Are the Reasoning Models Good at Automated Essay Scoring?*](https://doi.org/10.18653/v1/2025.findings-emnlp.445),
  Findings of EMNLP, 8388–8394. The [ACL Anthology abstract][yoshida] reports
  intraclass correlations around 0.7 for repeated o3-mini and o4-mini ratings
  of TOEFL11 essays and 0.95 for GPT-4o mini. It evaluates expert agreement
  separately. The coefficients leave exact part changes, settings, retries
  and exclusions unknown. A large spread between essays can coexist with
  different marks on the same essay.
- **Weak for transfer to exams.** Rajarshi Haldar and Julia Hockenmaier
  (2025), [*Rating Roulette: Self-Inconsistency in LLM-As-A-Judge Frameworks*](https://doi.org/10.18653/v1/2025.findings-emnlp.1361),
  Findings of EMNLP, 24986–25004. The [abstract][roulette] reports low
  agreement across repeated ratings in text generation benchmarks. It does
  not specify a matched school rubric, run settings or comparable scores.
- **Moderate for testing partial credit separately.** Abigail Gurin Schleifer,
  Moriah Ariely, Beata Beigman Klebanov, Asaf Salman and Giora Alexandron (2026),
  [*Quality-Conditioned Agreement in Automated Short Answer Scoring: Mid-Range Degradation and the Impact of Task-Specific Adaptation*](https://doi.org/10.18653/v1/2026.bea-1.29),
  BEA workshop, 432–442. On several hundred answers to two biology questions,
  the [abstract][biology] reports worse agreement with expert scores in the
  middle of the scale for three few-shot LLMs and a tuned encoder. Human
  agreement was steadier. Within-model repetition on these answers remains open.
- **Weak for unchanged inputs.** Haotian Deng, Chris Farber, Jiyoon Lee and
  David Tang, [*Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness*](https://arxiv.org/abs/2601.08843v1),
  arXiv preprint 2601.08843. The [January 2026 abstract record][deng]
  reports that Qwen 2.5-72B on SciEntsBank was sensitive to synonym changes
  and aligned less well on finer labels. The [review of #240][review] flags
  meaning and grammar changes in the examples. This limits even the inference
  about paraphrases. No fixed-input disagreement rate follows from the abstract.
- **Moderate for the sampling method, no local rate.** Robinson Ferrer,
  Damla Turgut, Zhongzhou Chen and Shashank Sonkar (2026),
  [*When Can We Trust LLM Graders? Calibrating Confidence for Automated Assessment*](https://arxiv.org/abs/2603.29559),
  arXiv preprint and [software][ferrer] for RiceChem, SciEntsBank and Beetle.
  The [estimator][estimate] duplicates grading instances and passes a seed
  to batched inference. Its [vote share][vote] measures support for the most
  common verdict. For example, if two of three votes agree, the majority
  share is two thirds and only one of three pairs agrees. The release excludes raw
  prediction files, so the rate and effect of parse failures remain unverified.

[yoshida]: https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2025.findings.xml#L36402-L36410
[roulette]: https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2025.findings.xml#L51477-L51486
[biology]: https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2026.bea.xml#L430-L444
[deng]: https://github.com/xiuguangli/DailyArxiv/blob/8b7087789c613256b2bf5c30a647f0fb0cfb9813/public/data/2026/01/2026-01-15_cs.LG.json#L1006-L1018
[review]: https://github.com/Mosaic-Labs-Dev/vanilla/pull/240#pullrequestreview-6363636316
[ferrer]: https://github.com/sonkar-lab/llm_grading_calibration/tree/8eff4effe56ff09481d894d75f468c863ce1630c
[estimate]: https://github.com/sonkar-lab/llm_grading_calibration/blob/8eff4effe56ff09481d894d75f468c863ce1630c/src/grading_calibration/confidence/self_consistency_confidence.py#L86-L133
[vote]: https://github.com/sonkar-lab/llm_grading_calibration/blob/8eff4effe56ff09481d894d75f468c863ce1630c/src/grading_calibration/inference/self_consistency.py#L78-L110

## Reproduce the paired counts

Run with Python 3 and DuckDB 2.0.1 beside the [score file][scores]
(Git blob `b29a8a1fb99bd567c391c56b0eaf74026132559a`). No report text or
model calls are needed. The output shows the study condition, model, logged
temperature, number of valid pairs, changes on each of the five ratings, total
changes on the first four, and pairs where only criteria changed. Incomplete
groups also print a second line limited to reports with all ten runs.

```python
from collections import defaultdict
from itertools import combinations
import duckdb

rows = duckdb.sql("""
    SELECT condition, model_version, temperature, report_id, run, parse_ok,
           finding_completeness, diagnostic_accuracy, clarity_structure,
           clinical_appropriateness, overall_global_quality
    FROM 'scores.parquet'
    WHERE condition IN ('C1','C2') AND variant = 'v1' AND top_p = 1
""").fetchall()
assert len(rows) == 12000
groups = defaultdict(lambda: defaultdict(dict))
for c, model, t, report, run, ok, *s in rows:
    trials = groups[c, model, t][report]
    assert run not in trials
    assert (ok and all(x in range(1, 6) for x in s)) or (not ok and s == [None] * 5)
    trials[run] = s if ok else None
for key, reports in sorted(groups.items()):
    assert len(reports) == 100
    for trials in reports.values():
        assert sorted(trials) == list(range(10))
    for complete in (False, True):
        pairs = [(a, b) for r in reports.values() if not complete or all(r.values())
                 for a, b in combinations(r.values(), 2) if a and b]
        changed = [sum(a[j] != b[j] for a, b in pairs) for j in range(5)]
        hidden = sum(a[-1] == b[-1] and a != b for a, b in pairs)
        print(key, len(pairs), changed, sum(changed[:4]), hidden)
        if len(pairs) == 4500:
            break
```

[park]: https://github.com/siksimi/llm-judge-radiology-reproducibility/tree/c5e5c978041adc6c7e84105cb3844fddd84e3103
[meta]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/.zenodo.json
[errata]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/ERRATA.md
[runner]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/src/judge_runner.py
[prompt]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/prompts/v1.txt
[scores]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/runs/scores.parquet
[diff]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/revision/analysis/out/r1_11_absolute_disagreement.csv
[cfg]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/config.yaml
[client]: https://github.com/siksimi/llm-judge-radiology-reproducibility/blob/c5e5c978041adc6c7e84105cb3844fddd84e3103/src/llm_client.py
