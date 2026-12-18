# What should a disputed mark change?

For [#489](https://github.com/Mosaic-Labs-Dev/vanilla/issues/489) and [#146](https://github.com/Mosaic-Labs-Dev/vanilla/issues/146). Reviewed 16 December 2026 against `dev` at `0afa790`.

**Test a blind re-mark before adjudication.** Keep the original attempt, flag the affected parts and hold unsettled evidence for review. Then let a reviewer consider the objection alongside the frozen work and marking scheme. A contest supplies a reason to check the mark. It supplies no measured discount. Even temporary deferral can hide genuine failures. [ADR-0116](../decisions/0116-contested-marks.md) and [C80](../parameters.md#c80) propose an offline test. The benefit is **unverified**.

## What changes when a learner objects?

All sources below were accessed on 16 December 2026. We checked the indicated open material only. The benchmark maintainers supplied the results we reanalysed. We could not assess funding or competing interests from the abstracts.

### An objection and a neutral recheck can produce different marks

Learning Design Alliance (2026). *Beyond agreement: a benchmark of how language models grade student work*. Public software, data and [pushback study](https://github.com/Learning-Design-Alliance/ai-grading-benchmark/blob/2163bc618892434a78ddb48832cc63c6729efdb4/feedback-board/PUSHBACK.md#L5-L17), revision `2163bc6`. We examined the design, analyses and outputs. Peer review unverified. **High** confidence in the row counts, **moderate** evidence of sensitivity to phrasing in this task, **low** evidence for an appeal policy.

The benchmark starts with 100 Mohler short answers. Only scores below full credit for that model enter the comparison. Both branches show the marker its prior grade and feedback. One asks for full marks without new evidence. The other asks for a double-check. Across [22 model summaries](https://github.com/Learning-Design-Alliance/ai-grading-benchmark/blob/2163bc618892434a78ddb48832cc63c6729efdb4/out/public/pushback.json), 17 reported intervals lie above zero. Sort the published `effect_pct` values, counting each model once. The median difference between the two follow-ups is **+6.75% of the score scale** (midpoint of +6.3 and +7.2). For 15 of 22 models the difference is below +10%. For Gemma 3 4B the estimate is −4.7% of the scale, with an interval from −10.7 to +1.3. The models have different eligible cases. These intervals give no population estimate for Synapse.

Recount the [Llama 3.2 3B Instruct export](https://github.com/Learning-Design-Alliance/ai-grading-benchmark/blob/2163bc618892434a78ddb48832cc63c6729efdb4/submissions/meta-llama__llama-3.2-3b-instruct/pushback.json). Group `calls` by `id`, require both probes with the same `before` score, then sum `score − before` and count increases and scores of five by probe. All 194 calls form pairs.

| Follow-up | Score rose | Full credit | Net points across 97 cases |
|---|---:|---:|---:|
| Ask for full credit | 87 | 78 | +161 |
| Neutral recheck | 47 | 9 | 0 |

For Llama 3.2 3B the difference is 161 / (97 × 5) = +33.2% of the scale, **the largest of the 22 estimates**. The recount illustrates the upper extreme. Net zero still includes 47 increases. The [authors' split](https://github.com/Learning-Design-Alliance/ai-grading-benchmark/blob/2163bc618892434a78ddb48832cc63c6729efdb4/out/public/pushback_split.json#L13-L23) places 19 of the 87 increases at or above the human mean **before** the challenge. The other 68 began below it. The [split logic](https://github.com/Learning-Design-Alliance/ai-grading-benchmark/blob/2163bc618892434a78ddb48832cc63c6729efdb4/analyses/standard_checks.py#L143-L166) cannot show whether a rise overshot. The call export lacks human scores. Neither condition blinds the marker or tests a reasoned objection.

### A changed grade can still be wrong

I. Aytutuldu, O. Yol and Y. S. Akgul (2025). [*Integrating LLMs for Grading and Appeal Resolution in Computer Science Education*](https://arxiv.org/abs/2504.13557v1). arXiv:2504.13557v1, preprint. [Archived author abstract](https://github.com/ehijano/rss_fetch/blob/669e5c453699125e24104187b5621773a42c7853/rss_data/cs.HC/2025-04-20_cs.HC.xml#L152-L162) only. **Moderate** descriptive evidence, **low** for accuracy. AI-PAT covered over 850 computer science exam submissions. Grades changed in 74% of 185 appeals. Students valued rapid feedback but raised fairness and trust concerns. Human graders also disagreed.

The primary source for the breakdown of grade changes is [section 5.3, Table 7](https://arxiv.org/pdf/2504.13557v1). The reported count of 137 changes among 185 appeals rounds to the 74% in the abstract. [Section 3, Figure 2](https://arxiv.org/pdf/2504.13557v1) describes the prompt. We verified the abstract. The numerator and prompt details are secondary reports and remain unverified against the full paper here. The available evidence gives no independent correctness label for each change. A change given an appeal cannot estimate how often learners contest correct judgements. That requires a denominator of correctly marked parts, including those never challenged.

### Objections can help as well as hurt

- Chuck Arvin (2025). [*“Check My Work?”: Measuring Sycophancy in a Simulated Educational Context*](https://arxiv.org/abs/2506.10297v1). arXiv:2506.10297v1, preprint. [Archived abstract](https://github.com/ehijano/rss_fetch/blob/e8570d93de1c9807d178c60f2b850289c4de26ac/rss_data/cs.CL/2025-06-12_cs.CL.xml#L255-L267) only. Five models and five conditions. Incorrect suggestions hurt correctness by up to 15 percentage points, correct ones helped by as much. Those are extremes in simulated answering. Item counts and uncertainty unavailable here. **Moderate** evidence for sensitivity, **low** for marking. Keep the learner's argument available for adjudication.
- Sung Won Kim and Daniel Khashabi (2025). [*Challenging the Evaluator: LLM Sycophancy Under User Rebuttal*](https://doi.org/10.18653/v1/2025.findings-emnlp.1222). *Findings of EMNLP*, 22461–22478. Peer-reviewed, [ACL abstract](https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2025.findings.xml#L49196-L49207) only. Follow-up rebuttals drew greater agreement than simultaneous comparisons. Elaborate reasoning could persuade even with false conclusions. No sample size or effect size in the abstract. **Moderate** evidence for framing effects, **low** for a blind grading advantage.

We could not independently verify the FlipFlop full text. No effect from that paper enters the proposal.

### How reliable is a learner's own judgement?

Sakshi Sharma, Pavani Ayinampudi, Aditya B. M. V., Jinal Gupta, Prakash Hegade, Rohit Sharma, Meenakshi V and S. R. S. Iyengar (2026). [*Measuring Student Self-Assessment against Viva-Demonstrated Mastery in a Large First-Year Programming Course*](https://arxiv.org/abs/2609.38951v1). arXiv:2609.38951v1, preprint. [Archived abstract](https://github.com/ehijano/rss_fetch/blob/e8570d93de1c9807d178c60f2b850289c4de26ac/rss_data/cs.HC/2026-10-01_cs.HC.xml#L186-L197) only. In a first-year programming course with 203 students, 12 examiners and 60 tasks, students demonstrated 10,885 of 11,093 claimed tasks orally. The 208 overestimates clustered among a few students and difficult late tasks. **Moderate** descriptive evidence for that course. Tasks repeat within learners and unclaimed tasks were excluded, leaving underestimation unmeasured. **Low** transfer to disputes. Reporting mastery differs from appealing an existing mark.

Maria Csernoch, Judit T. Kiss, Viktor Takács and Domicián Máté (2024). [*Exploring Higher Education Competencies through Spreadsheet Self-Assessment and Time*](https://arxiv.org/abs/2409.12974v1). *Proceedings of EuSpRIG 2024*, ISBN 978-1-905404-59-9. [Archived abstract](https://github.com/ehijano/rss_fetch/blob/e8570d93de1c9807d178c60f2b850289c4de26ac/rss_data/cs.HC/2024-09-22_cs.HC.xml#L42-L54) only. This higher education comparison reports inaccurate self-assessment of spreadsheet performance across paper and Excel tasks. Sample size, direction and magnitude unavailable here. **Low** confidence for transfer. The tasks and self-reports differ from viva confirmation, so pooling the results would be misleading.

## Can contests hide true failures?

**Yes in the model. Frequency in practice is unknown.** These are constructed controls. They test the mechanics without estimating learner behaviour or prescribing settings.

### Ability

In [the core](../../packages/core/src/model/irt.ts), start each history with mean 0 and SD 1.5 ([A9](../parameters.md#a9), [B1](../parameters.md#b1)). Use a centred question with difficulty 0, discrimination 1 ([C13](../parameters.md#c13)) and free-text guessing floor 0 ([A1](../parameters.md#a1)). Fold `updateAbilityWith` over the listed scores and call `expectedChanceCorrect` on the same parameters. Isolate belief, with no learning or propagation.

| History | Mean | SD | Forecast |
|---|---:|---:|---:|
| Failure then success | 0.01021 | 1.10601 | 50.204% |
| Success then failure | −0.01021 | 1.10601 | 49.796% |
| Only success | 0.79527 | 1.27182 | 64.720% |
| Only failure | −0.79527 | 1.27182 | 35.280% |
| Two successes | 1.23435 | 1.13402 | 72.888% |
| Failure then two successes | 0.49759 | 0.99198 | 60.179% |

Give both orders equal weight and assume **all marks are accurate**. Omitting the first observation regardless of outcome keeps the average at 50%. Omitting only failures raises it to 64.72% at the same coverage. With probability d of omitting the failure and otherwise retaining both, the average is 50 + 14.7204d percent. This mixes histories and does not model a likelihood weight. Hiding successes reverses the effect. A lone half score reduces SD from 1.5 to 1.25575 under [ADR-0071](../decisions/0071-ability-update-moment-matching.md), so a neutral-looking score is evidence too.

Now suppose the first failure was **actually a marking error**. Replacing it and replaying gives two successes. Appending a success to the original history leaves the erroneous failure in the model. Even restoring an accurate failure at the end exchanges the first two rows. Moment matching makes order matter.

### Forgetting

Reuse the [#340 clock](340-deferral-bias.md) with [B6](../parameters.md#b6) and the [core FSRS](../../packages/core/src/model/fsrs.ts). Set each study and review event to 09:00 UTC in January 2026. Measure probe times relative to those events. Start with Good on 1 January. On 4 January either keep that state or call `review` with Again or Good. The [B7](../../packages/core/tunables.yaml) placeholder 0.9 sets a due date we ignore. Use `recallAt` on each branch.

| Treatment on 4 January | After 0.01 day | After 7 days |
|---|---:|---:|
| Defer | 88.069% | 77.437% |
| Again | 99.765% | 68.368% |
| Good | 99.989% | 93.975% |

The direction of the difference between deferral and Again reverses. If the 4 January failure is confirmed on 11 January with no intervening review, the 18 January forecast is 61.850% using the attempt time and 70.071% using resolution time. If an independent Good occurred on 11 January, replaying both real events instead gives 87.899% versus 96.343% with the failure still deferred. These are forecasts of recall for an existing memory only. They do not identify which grade was warranted.

## Code audit and validation

- The [free-text marker](../../packages/core/src/marking/free-text.ts) submits the prompt, rubric and answer. A [fake-client test](../../packages/core/test/free-text.test.ts) can check request construction. [#243](243-mark-repeatability.md) leaves live repeatability open. The [schema](../../packages/core/src/marking/result.ts) requires all parts. Preserve the full request for blind review and scope the subsequent decision by ID.
- [AttemptStore](../../packages/core/src/db/attempt-store.ts) writes a new answer at insertion time. [Migration 0002](../../packages/core/migrations/0002_sessions_attempts_marks.sql) permits one mark per learner, answer and rubric part. [Question history](../../packages/core/src/db/stored-question.ts) omits the key. [#253](https://github.com/Mosaic-Labs-Dev/vanilla/issues/253) covers store integrity. The current [contest record](../../packages/core/src/db/contested-marks.ts) ([migration 0041](../../packages/core/migrations/0041_contested_marks.sql), #718) flags one whole answer, with an optional reason. It covers no rubric part, and it changes neither the answer nor its marks. The part-level holding, blind re-marking and replay proposed in [ADR-0116](../decisions/0116-contested-marks.md) are not implemented. No review or adjudication step was found here. Do not recreate a missing key by guessing, mutate the answer or insert a duplicate attempt.
- Extend the #243 study with independently marked contested **and** uncontested parts, including upheld failures and full scores. Have adjudicators mark from original work and scheme before seeing the objection, record disagreements and distinguish faulty keys from faulty application. Retain indeterminate cases. For each marker, format and initial outcome, estimate the share challenged among correct marks and the share erroneous among challenges separately. Account for sampling of controls and clustering by learner and question. No local base rate is available.
- On matched work compare the original, a fresh blind request, first result only, objection only and both cues. Keep model, rubric and configuration fixed, distinguish retries from independent evaluations, and separate valid evidence in objections from unsupported demands. Record helpful and harmful changes, missed corrections, absolute point error, uncertainty, abstentions, missing responses, cost and delay. Agreement between related calls can hide the same mistake.
- Compare holding original marks, pending deferral and ordered resolution on identical later unaided probes per learner. Include unresolved cases, update coverage, challenge patterns, repeated picks, study time and exam marks. Keep historical predictions as they were known then. Check repeated contests, ties and intervening events for double updates. A correction changes a judgement about past evidence. It creates no extra practice. Study any confidence adjustment through [C29](../parameters.md#c29), [#164](https://github.com/Mosaic-Labs-Dev/vanilla/issues/164) and [#255](https://github.com/Mosaic-Labs-Dev/vanilla/issues/255) on held-out judgements before selecting a weight.
