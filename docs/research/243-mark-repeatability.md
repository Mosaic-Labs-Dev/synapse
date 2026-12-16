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
  steps from 1 to 5. Compare only the full-rubric runs with each other. The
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
  that changed. The [separate comparison with human scores][summary] uses predictions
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
