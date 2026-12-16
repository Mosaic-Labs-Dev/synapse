# Will the same marker give the same part score twice?

**Keep [C5](../parameters.md#c5)'s fixed rubric and [one part per item](../decisions/0039-per-item-marking.md).**
The rubric defines the criteria. Repeatability of the scores in Synapse is **unverified**
([#243](https://github.com/Mosaic-Labs-Dev/vanilla/issues/243)).
Two runs can make the same mistake. Even equal totals can hide changes to individual items.

## A repeated essay-scoring experiment

Abdelrahman Mohsen (2026), [*Rubric-Aware LLM Essay Scoring: An Experimental Study*][study].
Public technical report and software on GitHub, 15 December. Accessed 16 December 2026.
**Weak for transfer.** A recent single-model experiment, with no independent replication,
peer review, learner ages or conflicts of interest verified. ELLIPSE measures aspects
of English writing quality, unlike a set of distinct items of knowledge.

- **Setup.** Two runs on the same 782 held-out essays, six criteria scored in half-point
  steps from 1 to 5. Pair runs only within the same rubric condition. The
  [inference notebook][notebook] builds each request from the essay and condition.
  It specifies Qwen2.5-7B-Instruct in 4-bit NF4, temperature 0.7, top-p 0.95,
  and varies the seed by repeat and attempt. This tests fresh draws under a sampling
  policy. It leaves fixed-seed replay open. The notebook warns of earlier batch-level
  seeding. The exact model revision and seed procedure behind the saved runs are unverified.
- **Result.** The [repeat table][repeat] reports quadratic weighted kappa of 0.463
  for cohesion, 0.587 for syntax, 0.490 for vocabulary, 0.470 for phraseology,
  0.485 for grammar and 0.470 for conventions. Every criterion shows some disagreement.
  [Kappa][qwk] compares observed squared differences with those expected from the
  marginal score distributions. Its complement cannot tell us the fraction of marks
  that changed. The mean across criteria was 0.494 with full descriptors and 0.531
  with names alone. More detail did not guarantee higher repeat agreement here.
  These conditions have different prompts and potentially different score distributions. The [separate comparison with human scores][summary] uses predictions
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

Jei Youn Park, Suji Lee, Yongsik Sim and Youho Myong (2026), [*Reproducibility
of large language models as judges of radiology report quality*][park].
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
share a date. Model, date and serving environment differ. These paired counts
describe the release and cannot rank models or isolate the cause of variation.

**Exclusions matter.** Keep the separate temperature experiment (C2) apart.
For Qwen the four criteria differed on 0, 5,305 and 8,574 of 18,000 comparisons
at temperatures 0, 0.3 and 0.7 respectively, pairing only within a setting.
At temperature 1, five of 1,000 calls failed parsing, each on a different
report. The authors report misspelled keys and no retry for malformed replies.
Each failure removes nine run pairs and hence 36 criterion comparisons.

- Keeping all valid pairs gives **9,694 / 17,820** differences (54.40%).
- Dropping all five affected reports gives **9,299 / 17,100** (54.38%).
- The missing 180 comparisons could contribute anywhere from zero to 180
  differences for a conservative bound of **53.86–54.86%** on the full set.
  Neither an invalid reply nor a missing mark earns zero credit.

### Reproduce the paired counts

Run with Python 3 and DuckDB 2.0.1 beside the [score file][scores]
(Git blob `b29a8a1fb99bd567c391c56b0eaf74026132559a`). No report text or
model calls are needed. The output shows the study condition, model, logged
temperature, number of valid pairs, changes on each of the five ratings, total
changes on the first four, and pairs with hidden changes. Incomplete groups also
print a second line limited to reports with all ten runs.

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
groups = defaultdict(lambda: defaultdict(dict))
for c, model, t, report, run, ok, *s in rows:
    trials = groups[c, model, t][report]
    assert run not in trials
    assert (ok and all(x in range(1, 6) for x in s)) or (not ok and s == [None]*5)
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
