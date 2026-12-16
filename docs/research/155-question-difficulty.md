# Estimating the difficulty of generated questions

[Question #155](https://github.com/Mosaic-Labs-Dev/vanilla/issues/155) · [Parameter C4](../parameters.md#c4) · [Question generation](https://github.com/Mosaic-Labs-Dev/vanilla/issues/79)

**Keep the LLM's initial estimate and check its predictions on later answers.** The evidence supports testing whether a model can order questions by difficulty. It gives little reason to trust raw estimates in logits for a new course.

## Two different estimates

- **Before generation**, [the selector](../../packages/core/src/selector/score.ts) needs the difficulty of a typical exam question on a map item. This affects both the chance of success and the [time estimate](../decisions/0058-expected-time-per-question.md). Reference it to exam format and the assessed skill. One unusually difficult practice question should leave this reference intact.
- **After generation**, [the queue](../../packages/core/src/queue/types.ts) holds the difficulty of the actual question, including its wording, format and options. [C4](../parameters.md#c4) permits an LLM estimate. The [IRT code](../../packages/core/src/model/irt.ts) rejects a missing estimate. Preserve missingness and obtain an estimate before scoring. The zero in [A9](../parameters.md#a9) initializes ability.

## What one learner can tell us

[The IRT likelihood](../../packages/core/src/model/irt.ts) depends on the difference between ability θ and question difficulty b, with discrimination [C13](../parameters.md#c13) and guessing floor [A1](../parameters.md#a1). Adding the same constant to θ and b leaves the likelihood unchanged. On the [free-text test settings](../../packages/core/test/irt.test.ts), `chanceCorrect` gives 0.5 for (θ, b) = (0, 0) and (1, 1), but about 0.269 for (0, 1). The prior anchors the scale by convention. A single correct answer cannot tell us whether this question was easy or the learner was strong.

Many answers can reveal **predictive bias under a fixed model**. For example, a learner might repeatedly solve the generated multiple-choice questions more often than predicted. The distractors could be weak, the ability estimate stale, or recall better than expected. A correction that predicts this learner's later outcomes can help without identifying a population difficulty.

### Proposed comparison

[Decision review #223](https://github.com/Mosaic-Labs-Dev/vanilla/issues/223) considers this protocol.

1. **Keep the reference fixed.** Estimate typical difficulty from the relevant exam task and format before generation. Estimate the individual question after seeing the exact stem, options and rubric. Ask for the same ability scale and record the prompt and model versions. With no defensible reference, flag the gap instead of copying a convenient practice estimate. Check within-course ordering against independent reference judgements where available. A question ranked easier than another can still be hard for this learner.
2. **Predict before observing.** For one learner at a time, replay in order. Use the same pre-answer ability and uncertainty, recall state, guessing floor, discrimination and conditions in both forecasts. Start with first unaided, directly marked, single-item binary attempts. Report exclusions including hints, disputes, partial credit and reused stems. Keep multi-item rubric evidence separate per [ADR-0039](../decisions/0039-per-item-marking.md). Keep all data local per [ADR-0006](../decisions/0006-per-student-data-only.md).
3. **Fit a candidate only on earlier sessions.** Compare unadjusted C4 against C4 plus a single offset within the same format, course and generator version. Fit the offset by minimizing the mean negative log likelihood of the earlier binary outcomes. For each trial, pass the adjusted difficulty into the same forecast that combines ability and recall ([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)). A positive offset makes the question harder. Maintain the baseline's update path in both forecasts to isolate the prediction test. Never feed an answer back into its own forecast.
4. **Evaluate on identical later questions.** Freeze the fit before the holdout. Compare paired log loss, predicted versus observed success, coverage and uncertainty across sessions. Report errors by format and delay. Hold out entire question families where near duplicates could leak. Keep C4 if the fit fails, the history is sparse, all earlier outcomes agree, conditions drift or improvement is inconclusive. No minimum sample, offset magnitude or acceptance margin is established. This comparison concerns selected questions only. It cannot prove improvement under a changed selector.
5. **Before deployment**, test a fresh end-to-end replay with separate state updates for each method and run the [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) student comparisons at matched study time. Check exam marks and expected minutes separately, since [C59](../parameters.md#c59) also uses difficulty. Keep both production paths unchanged until a reviewed proposal can defend adoption.

The offset is **team judgement, unverified**. It could overfit a short run of answers. [Proposed ADR-0079](../decisions/0079-evaluate-question-difficulty.md) covers evaluation only.

## Simulator audit

[Run 002](../evidence/simulator-run-002.md) cites Kolesnikova et al. for noise in estimated difficulty. [The setting](../../packages/sim/src/students.ts) is 1.17. [The experiment](../../packages/sim/src/experiment.ts) draws one true difficulty per map item, then adds independent normal error to form a noisy estimate. This tests uncertainty in a course map. It cannot measure variation among questions generated on the same item.

Let X have variance 1 and let Y = X + E with independent error of standard deviation s. Covariance is 1, so Pearson correlation is 1/√(1 + s²). The simulator assumes both draws are normal. In this case the population Spearman rank correlation is (6/π) asin(Pearson/2), as implemented by Hofert et al. below.

```sh
node --input-type=module <<'JS'
import { EVIDENCE } from "./packages/sim/dist/students.js";
const r = 1 / Math.sqrt(1 + EVIDENCE.difficultyNoise ** 2);
console.log(r.toFixed(4), (6 / Math.PI * Math.asin(r / 2)).toFixed(4));
JS
```

Run after `npm run build` on [7b2efad](https://github.com/Mosaic-Labs-Dev/vanilla/tree/7b2efad). The implied correlations are **0.6497 Pearson and 0.6319 Spearman**. They describe the population under the simulation assumptions. A finite course can give different results. Even a verified rank correlation could not identify a logit error scale by itself. Shifting every estimate by the same amount preserves order while changing predicted success. Keep 1.17 labelled as an **unverified scenario** pending direct evidence on the same scale. See [#222](https://github.com/Mosaic-Labs-Dev/vanilla/issues/222) for the attribution follow-up. The full paper's numerical results and any supplementary analyses are unverified here.

## Sources and limits

Accessed 2026-12-16. Ratings refer to the specific use stated.

- **Diana Kolesnikova, Kirill Fedyanin, Abe D. Hofman, Matthieu J. S. Brinkhuis & Maria Bolsinova (2026). [Estimating Item Difficulty with Large Language Models as Experts](https://arxiv.org/abs/2605.18562v1).** arXiv preprint, abstract only. Three models in six primary-school mathematics domains, crossing absolute versus pairwise judgements, hard decisions versus token probabilities and zero-shot versus few-shot prompting. The authors report moderate to strong Spearman correlations with empirical difficulty. Pairwise judgements performed better without refinements. Absolute judgements also aligned better with examples and token probabilities. **Moderate for testing ranking within similar domains, weak for transfer.** The abstract gives no numerical 0.65 target. Item counts, learner counts, reproducibility, conflicts and peer review remain unverified.
- **Marius Hofert, Ivan Kojadinovic, Martin Maechler & Jun Yan (2026). [Multivariate Dependence with Copulas, R package copula 1.1-7](https://github.com/cran/copula/blob/d0ddd79049170bad2dfd243f86bb483e91c3108f/R/normalCopula.R#L131-L136).** Technical source. The pinned implementation exposes both directions of the Gaussian rank conversion. **Strong for checking the formula** on continuous Gaussian draws. No learner sample or evidence that these assumptions hold on generated questions. Author-maintained software, independent review and conflicts unverified.

### How closely do estimates agree with other evidence?

All studies below were checked through their abstracts. For Li et al. the publication record, analysis code and a sample of released results were checked as well. Full-text methods, participant ages and counts beyond those given here, conflicts of interest and independent replications remain **unverified**. For arXiv preprints, peer review and reproducibility beyond the abstract remain unverified. Estimates from different scales and populations should be read separately.

- **Manar Al-lawama, Omar Altamimi & Eyad M. Altamimi (2026). [Evaluating the ability of AI models to generate level-specific medical MCQs with variable difficulty](https://doi.org/10.1186/s13104-026-07683-z).** *BMC Research Notes*, peer-reviewed journal, [open record](https://pmc.ncbi.nlm.nih.gov/articles/PMC12934029/). Two blinded experts assessed 100 ChatGPT-generated paediatrics MCQs intended for clinical-year medical students. Agreement between AI-predicted and expert-rated difficulty was low (κ = 0.06). **Moderate for checking generated questions against reviewers** in this setting. Two judges in one subject cannot establish actual student performance. Audit distractor plausibility as well as the intended difficulty.
- **Thiago Brant, Julien Kühn & Jun Pang (2026). [Estimating Exam Item Difficulty with LLMs: A Benchmark on Brazil's ENEM Corpus](https://arxiv.org/abs/2602.06631v1).** arXiv preprint. Ten models evaluated against official IRT parameters for 1,031 exam questions. The authors report moderate rank agreement for the best models alongside systematic underestimation and worse performance on multimodal questions. **Moderate for separating ordering from calibration**, weak for extrapolation from existing Brazilian exam items to generated ones. Test diagram-dependent questions separately. No transferable offset follows.
- **Pooya Razavi & Sonya Powers (2025). [Estimating Item Difficulty Using Large Language Models and Tree-Based Machine Learning Algorithms](https://arxiv.org/abs/2504.08804v2).** arXiv preprint. In 5,170 K–5 reading and mathematics items, direct ratings varied by grade. Tree models using extracted features achieved correlations as high as 0.87 and lower errors than direct ratings. **Moderate for considering structured features** such as linguistic demands, weak for direct prompting. The maximum comes from a trained method. Synapse has no equivalent labelled item bank.
- **Xiaomeng Xiong, Marcus Walker & Yanlin Jiang (2026). [LLMs as Judges and Examinees for Medical Item Difficulty Prediction](https://arxiv.org/abs/2610.38402v2).** Recent arXiv preprint. On USMLE and PANCE, pairwise judgements were more consistent than absolute ratings. The best configurations, combining signals with item features, reached Spearman 0.447 and 0.494 respectively. Item counts unverified. **Weak for transfer**, useful as a check on mathematical-domain results. Try pairwise comparisons as an ordering audit, with model-call cost recorded. No logit scale is implied.
- **Ming Li, Han Chen, Yunze Xiao, Jian Chen, Hong Jiao & Tianyi Zhou (2026). [Can LLMs Estimate Student Struggles? Human-AI Difficulty Alignment with Proficiency Simulation for Item Difficulty Prediction](https://doi.org/10.18653/v1/2026.findings-acl.1270).** *Findings of ACL 2026*, 25414–25441, peer-reviewed conference publication. [Open abstract](https://aclanthology.org/2026.findings-acl.1270/) and [authors' artifacts](https://github.com/MingLiiii/Difficulty_Alignment/tree/b4866e66a644a0dfe2ca6454a0a02cdc837b2934). The repository describes 21 models, four tasks and eight prompting conditions. Larger models and proficiency instructions did not reliably improve alignment with human difficulty. **Moderate for questioning solver performance as a proxy for human difficulty.** A model successfully answering a question is insufficient evidence of appropriate difficulty. See the reproducibility limit below.

### Independent artifact check

The [direct ratings](https://github.com/MingLiiii/Difficulty_Alignment/tree/b4866e66a644a0dfe2ca6454a0a02cdc837b2934/model_results/diff) in the eight files checked contain only model responses. [The upstream analysis](https://github.com/MingLiiii/Difficulty_Alignment/blob/b4866e66a644a0dfe2ca6454a0a02cdc837b2934/utils.py#L95-L140) also expects reference difficulties. Without them these files support a check on ties and parsing coverage, not reproduction of human agreement.

| Task and rows per file | Model | Exactly one numeric box | Distinct extracted ratings | Most frequent rating (count) |
| --- | --- | ---: | ---: | ---: |
| Cambridge (793) | GPT-4o | 793 | 25 | 65 (157) |
| Cambridge (793) | GPT-4o mini | 793 | 30 | 65 (171) |
| Cambridge (793) | Qwen2.5 7B | 793 | 14 | 50 (431) |
| Cambridge (793) | Llama 3.1 8B | 686 | 78 | 60 (82) |
| USMLE (667) | GPT-4o | 667 | 23 | 0.7 (187) |
| USMLE (667) | GPT-4o mini | 667 | 17 | 0.7 (364) |
| USMLE (667) | Qwen2.5 7B | 665 | 11 | 0.6 (348) |
| USMLE (667) | Llama 3.1 8B | 474 | 52 | 0.8 (105) |

Repeated ratings are common even when every response parses. Report ties, scale and invalid outputs before quoting a rank correlation. These counts describe the selected files only. The strict parser below accepts a single unsigned numeric box without checking scale or meaning. It omits the upstream fallback heuristics. Neither the number of distinct ratings nor the parsing rate measures accuracy.

To repeat, use Python 3.10+ in the linked `model_results/diff` directory at commit `b4866e6`. No model calls are required.

```python
from collections import Counter
import json, re

for task in ("Cambridge", "USMLE"):
    for model in ("gpt4o", "gpt4omini", "Qwen25_7B", "Llama3_1_8B"):
        counts = Counter()
        with open(f"{task}_{model}_results.jsonl") as stream:
            for n, line in enumerate(stream, 1):
                row = json.loads(line)
                assert set(row) == {"model_response"}
                boxes = re.findall(r"\\boxed\s*\{\s*(\d+(?:\.\d+)?)\s*\}", row["model_response"] or "")
                if len(boxes) == 1:
                    counts[float(boxes[0])] += 1
        print(task, model, n, counts.total(), len(counts), counts.most_common(1))
```
