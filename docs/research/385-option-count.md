# How many choices should a generated question offer?

[Research question #385](https://github.com/Mosaic-Labs-Dev/vanilla/issues/385) concerns the number of options *k*, including the correct answer, for [generated questions](https://github.com/Mosaic-Labs-Dev/vanilla/issues/97).

**Leave [C74](../parameters.md#c74) proposed and unset.** Three choices are worth testing. In the model, a fourth can add information when the learner takes it seriously and needs little extra time. The evidence does not show which of the policies below improves [exam-day marks per minute](../decisions/0003-objective-exam-marks-per-minute.md) here.

| Candidate for a comparison | What could favour it | What could go wrong |
| --- | --- | --- |
| Fixed count, including three | Comparable instructions, fewer distractors to write at three than at four or five. The studies below often favour three for test construction. | A quota can force weak options. A low count can discard a common error and increase blind guessing. |
| Key plus one choice per distinct plausible misconception | Allows the number of relevant errors to vary by item. | Naming a misconception does not show a student would make that error. With none, there is no valid multiple-choice item. No upper cutoff or reliable counting method emerged. See [#386](https://github.com/Mosaic-Labs-Dev/vanilla/issues/386). |
| Match the learner’s exam | Worth comparing for timed practice when the relevant section uses a known single-choice format. Preserves the nominal guessing odds and the number of choices to read. | Papers can mix counts or lack multiple choice. Matching the retrieval task under ADR-0003 does not establish that equal counts improve transfer. Preserve any [reserved questions](../decisions/0044-reserve-past-papers-use-isomorphs.md) for the timed assessment. |

## What the code assumes

- **Before generation.** [Proposed ADR-0072](../decisions/0072-selector-v1-working-choices.md) assumes four options. The [selector](../../packages/core/src/selector/score.ts) uses a guessing floor of 0.25 for multiple choice when predicting success on a taught item without a memory. The [simulator](../../packages/sim/src/simulate.ts) uses 0.25 both to simulate the answer and to update the belief. These paths cannot compare option counts as written.
- **At generation.** The [v1 schema](../../packages/core/src/queue/types.ts) requires at least two distinct options after trimming and one valid answer index ([A12](../parameters.md#a12)). It does not check whether a learner might believe each distractor. The minimum is a structural constraint.
- **After generation.** [A1](../parameters.md#a1) gives a uniform blind guess a chance of 1/k. [`guessingFloor`](../../packages/core/src/model/irt.ts) uses the actual option array length. [#291](https://github.com/Mosaic-Labs-Dev/vanilla/issues/291) asks storage to round-trip that length or the options with the attempt. Replaying an attempt needs the displayed count even if the generation target changes. Missing choices currently give a floor of zero, so a legacy record without choices cannot recover the original floor. Difficulty ([C4](../parameters.md#c4)) is a separate input and `questionParams` throws when it is null.

[C74 in core](../../packages/core/tunables.yaml) has `value: null`. The [reader](../../packages/core/src/tunables/tunables.ts) reports `sourceOf("C74")` as `unset` and `number("C74")` throws without an override. This records an open target only. It sets no generation rule and changes no past answer. [Simulator run 002](../evidence/simulator-run-002.md) varies timing noise, but the four-choice assumption leaves no estimate of extra reading time per option.

## Information per minute

For a single binary answer, measure how well correctness distinguishes nearby abilities. In the [core model](../../packages/core/src/model/irt.ts), let `z = logistic(a × (θ − b))` for ability θ, difficulty b and discrimination a. Then `p = 1/k + (1 − 1/k)z` and the derivative with respect to ability is `p′ = (1 − 1/k)a z(1 − z)`. For right and wrong answers the log-likelihood derivatives are `p′/p` and `−p′/(1−p)`. Their expected square gives Fisher information `I = p′² / (p(1−p))`. Divide by expected student minutes T. This measures information about ability from correctness alone. [ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md) values learning, which can differ even when information is identical.

Take a taught item with no prior memory, full focus and no switch or lesson. [B3](../parameters.md#b3) gives one minute for multiple choice at difficulty zero, initial [B10](../parameters.md#b10) speed factor one and [C59](../parameters.md#c59) factor exp(0). Include [B18](../parameters.md#b18) re-teaching, so `T = 1 + (1 − p) × 1.5`. Hold difficulty fixed and use [A9](../parameters.md#a9) ability zero and [C13](../parameters.md#c13) discrimination one. The counts span the Budescu and Nevo comparison below. The extra seconds column equals `60 × (Iₖ / (I₃/T₃) − Tₖ)`. **These are scenarios using existing guesses.** B3 has no separate reading cost by count.

| k | p | I per answer | T in minutes | I per minute | Change in answer seconds for a tie with three |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 0.7500 | 0.08333 | 1.3750 | 0.06061 | −22.50 |
| 3 | 0.6667 | 0.12500 | 1.5000 | 0.08333 | 0 |
| 4 | 0.6250 | 0.15000 | 1.5625 | 0.09600 | +14.25 |
| 5 | 0.6000 | 0.16667 | 1.6000 | 0.10417 | +24.00 |

Four beats three on this measure only while `T₄ / T₃ < I₄ / I₃ = 1.2`. Holding three at the baseline, four could take 14.25 extra answer seconds before tying, after accounting for the higher expected feedback cost. At abilities one [B1](../parameters.md#b1) standard deviation below and above zero this allowance is about 29.11 and 8.91 seconds respectively. These are **calculated break-even values**. No observed timings for this generator justify assuming equal times or scaling directly by k.

If the student eliminates d wrong options, keeps the key and guesses uniformly among the rest, the conditional probability is `1/(k−d)`. An obviously wrong fourth option then gives the same guessing odds as three. Under otherwise identical model assumptions the information gain vanishes, so any extra reading time hurts. Conversely, a convincing misconception can attract guesses away from the key. One response cannot identify an effective floor. Keep the A1 input distinct from this sensitivity check.

<details>
<summary>Reproduce the table and sensitivity check with Node 24 at the repository root</summary>

```sh
node --import tsx --conditions=development --input-type=module <<'JS'
import { chanceCorrect, guessingFloor } from "./packages/core/src/model/irt.ts";
import { loadTunables } from "./packages/core/src/tunables/tunables.ts";
const t = await loadTunables(), a = t.number("C13");
const answer = t.get("B3")["multiple-choice"], retry = t.get("B18")["multiple-choice"];
for (const theta of [0, -t.number("B1"), t.number("B1")]) {
  const q = { difficulty: 0, discrimination: a, guessing: 0 };
  const z = chanceCorrect(theta, q);
  const rows = [2, 3, 4, 5].map(k => {
    const options = Array.from({ length: k }, (_, i) => String(i));
    const c = guessingFloor({ format: "multiple-choice", options });
    const p = chanceCorrect(theta, { ...q, guessing: c });
    const I = ((1 - c) * a * z * (1 - z)) ** 2 / (p * (1 - p));
    const T = answer + (1 - p) * retry;
    return { k, p, I, T, rate: I / T };
  });
  for (const r of rows) {
    const extraSeconds = 60 * (r.I / rows[1].rate - r.T);
    console.log(theta, r.k, ...[r.p, r.I, r.T, r.rate, extraSeconds].map(x => x.toFixed(5)));
  }
}
JS
```

</details>

## How much of the observed error pattern would three choices omit?

In two public test datasets, keep the key and the two most frequently chosen wrong answers per item. Count wrong responses pointing to options outside that set. Group by **observed distinct choices**, since the response files cannot show a never-chosen option. Each wrong response has equal weight in the overall share. The range gives the smallest and largest within-item shares.

| Test | Observed choices | Items | Outside the retained set / wrong picks | Share | Item range |
| --- | ---: | ---: | ---: | ---: | ---: |
| Homeostasis | 3 | 7 | 0 / 1,535 | 0% | 0% |
| Homeostasis | 4 | 11 | 441 / 3,117 | 14.1% | 3.5–21.8% |
| Homeostasis | 5 | 2 | 96 / 418 | 23.0% | 14.7–39.3% |
| Grade 12 science | 5 | 31 | 2,126 / 7,714 | 27.6% | 6.7–45.1% |

For the 11 four-choice items, dropping a uniformly random wrong option would omit one third of wrong picks in expectation. Choosing the least popular drops 14.1% **in the same sample used to rank them**. That advantage is built into the calculation. Even with this hindsight, some items lose substantial coverage. Actual choices after deletion, the meaning of an error, time saved and later marks are unknown. These descriptive counts supply no model inputs.

<details>
<summary>Reproduce from the published R data with Python 3.10+ and rdata 1.1.0</summary>

Download [HCItest.rda](https://github.com/cran/ShinyItemAnalysis/blob/4cc1cf228cd6974dcd0069c814b796fc70d04acf/data/HCItest.rda), [HCIkey.rda](https://github.com/cran/ShinyItemAnalysis/blob/4cc1cf228cd6974dcd0069c814b796fc70d04acf/data/HCIkey.rda) and [SAT12.RData](https://github.com/cran/mirt/blob/283d82b898f6d1a04d6660159f2ce186e05c0d37/data/SAT12.RData) into the same directory. Exclude science item 32 because its key is disputed and omit code 8 for missing responses, as documented below.

```python
from collections import Counter, defaultdict
import rdata

h = rdata.read_rda("HCItest.rda")["HCItest"].iloc[:, :20]
key = rdata.read_rda("HCIkey.rda")["HCIkey"]["key"]
s = rdata.read_rda("SAT12.RData")["SAT12"].iloc[:, :31]
key_s = [1, 4, 5, 2, 3, 1, 2, 1, 3, 1, 2, 4, 2, 1, 5, 3,
         4, 4, 1, 4, 3, 3, 4, 1, 3, 5, 1, 3, 1, 5, 4]
for frame, keys in ((h,key), (s,key_s)):
    groups = defaultdict(list)
    for col, k in zip(frame, keys, strict=True):
        counts = Counter(frame[col])
        counts.pop(8, None)
        counts.pop(k)
        wrong = sorted(counts.values(), reverse=True)
        groups[len(wrong) + 1].append((sum(wrong[2:]), sum(wrong)))
    for n, rows in sorted(groups.items()):
        removed, errors = map(sum, zip(*rows))
        shares = [r / e for r, e in rows]
        print(n, len(rows), removed, errors, removed / errors, min(shares), max(shares))
```

</details>

## How to learn the count

This is a possible experiment, **unverified**. It creates no production rule.

1. Work within [one learner’s local data](../decisions/0006-per-student-data-only.md). Record the exam section and observed format, target and displayed counts, stem and option lengths, generator version, reviewed errors, chosen option, prior ability, delay and C4. Review each distractor for a distinct credible error, an unambiguous key and no accidental clues. Record a failed generation instead of filling a quota with implausible options.
2. Compare the policies above on matched families of new single-item questions. Randomise the policy within topic, prior ability and difficulty where feasible. Show one variant of each stem to avoid practice on the answer. Keep feedback and the later unaided exam-style assessment comparable. Report feasibility separately, including items with no valid distractor and sections where matching is impossible. Compare like-for-like feasible counts as well as overall policy coverage.
3. Use earlier sessions to estimate whether count and text length improve predictions of this learner’s answer time beyond [B3 × difficulty factor × speed](../decisions/0058-expected-time-per-question.md). Check on later sessions, keeping related stems together. Record response and feedback separately. Use [total study minutes](../decisions/0065-teaching-and-switching-cost-time.md) once, including lessons and switches. Inspect rapid guesses and interruptions separately. No count multiplier follows from existing timings.
4. At matched study time and delay, compare **later exam-style marks gained per minute**, using matched pre-practice performance as the reference. Report uncertainty by session and question family, error recurrence, the calibration of predicted success by actual count and information per minute. Report any crossover by initial success. Pre-specify sample sufficiency and meaningful improvement before testing. If evidence stays sparse, confounded or inconsistent, leave C74 unset. Before any selector change, [simulate across learner models](../decisions/0055-simulate-before-shipping-selection-rules.md), varying distractor quality and timing independently of the selector’s assumptions.

## Sources and limits

Checked **2026-12-16**. This targeted review covers the issue’s leads, contrasting results, open test data and evidence about generated choices. Ratings refer to the stated use. Ages, sample details, funding and conflicts beyond those listed below remain **unverified**. Several publisher, DOI and PubMed requests returned HTTP 403. The access level for each study matters. No reviewed source establishes an optimum for one learner’s generated practice.

### Data analysed above

- **J. L. McFarland (dataset author), [Homeostasis Concept Inventory responses](https://github.com/cran/ShinyItemAnalysis/blob/4cc1cf228cd6974dcd0069c814b796fc70d04acf/man/HCItest.Rd) and [key](https://github.com/cran/ShinyItemAnalysis/blob/4cc1cf228cd6974dcd0069c814b796fc70d04acf/man/HCIkey.Rd)**, *ShinyItemAnalysis* 1.6.0 (2026). Linked validation study by McFarland et al. (2017), [Development and validation of the Homeostasis Concept Inventory](https://doi.org/10.1187/cbe.16-10-0305), *CBE Life Sciences Education* 16(2), ar35. Checked the data and documentation. The reanalysis uses only the 20 response columns for 651 students. The validation article itself is unverified here. **Moderate** evidence for uneven use of response options in physiology. Item content varies with count.
- **P. Chalmers, [SAT12](https://github.com/cran/mirt/blob/283d82b898f6d1a04d6660159f2ce186e05c0d37/man/SAT12.Rd)**, *mirt* 1.49, drawn from Wood, Wilson, Gibbons, Schilling, Muraki & Bock (2003), *TESTFACT 4 for Windows*, Scientific Software International. Checked data and documentation. The technical dataset has 600 response rows across 32 grade 12 chemistry, biology and physics items. The documentation flags a possible key error on item 32. **Moderate** for the response pattern in this file. Recruitment and review status are unknown. No timed or randomised comparison in either file.

### Test construction and timing

- **T. M. Haladyna, S. M. Downing & M. C. Rodriguez (2002). [A review of multiple-choice item-writing guidelines for classroom assessment](https://doi.org/10.1207/S15324818AME1503_5).** *Applied Measurement in Education* 15(3), 309–333 per citation page. Peer-reviewed synthesis, full text, pp. 317–318. Across 27 textbooks and 27 studies or reviews overall, the authors favour plausible distractors and consider three options usually sufficient. Of seven studies on reducing counts, five found easier questions and two harder ones. The authors also describe greater discrimination with more effective distractors. **Moderate** for testing three and checking quality. These older classroom guidelines mix consensus with research, with no pooled timing estimate.
- **D. V. Budescu & B. Nevo (1985). [Optimal number of options: An investigation of the assumption of proportionality](https://doi.org/10.1111/j.1745-3984.1985.tb01057.x).** *Journal of Educational Measurement* 22(3), 183–196. Peer-reviewed study, [indexed abstract](https://github.com/hyemin20/SSM24_JEM/blob/0d6c1e368fb17df8112f700c0e9015729a738116/data/3_269%281980-1989%29.csv#L156). Three tests with two to five choices. The researchers measured items attempted within 10 and 15 minutes and time to completion. Performance slowed with more choices. Simple proportionality failed. The study supported a generalised version for mathematical reasoning and only partially for vocabulary or reading. The authors also report possible effects of deletion method. **Moderate** against multiplying B3 by k. The sample size and timing difference in seconds are missing from the abstract.
- **R. A. Ramos & J. Stern (1973). [Item behavior associated with changes in the number of alternatives in multiple choice items](https://doi.org/10.1111/j.1745-3984.1973.tb00808.x).** *Journal of Educational Measurement* 10(4), 305–310. Peer-reviewed study of French and Spanish reading exams, [indexed abstract](https://github.com/hyemin20/SSM24_JEM/blob/0d6c1e368fb17df8112f700c0e9015729a738116/data/2_345%281970-1979%29.csv#L129). Naturally four-choice items were significantly less reliable than naturally five-choice items. Rescoring five as four after dropping the least popular error gave no significant regression difference from natural fours. **Weak** counterevidence to always shortening. Different questions and retrospective scoring cannot establish a causal benefit of adding a choice.

### Practice, feedback and transfer

- **J. D. Karpicke (2017). [Retrieval-based learning: A decade of progress](https://doi.org/10.1016/B978-0-12-809324-5.21055-9).** *Learning and Memory: A Comprehensive Reference*, 2nd ed., vol. 2, 487–514. Full narrative review, §§2.27.3.1 and 2.27.4.4, no pooled sample. Reports that extra alternatives helped later memory at high initial retrieval success and hurt it at low success, citing Butler, Marsh, Goode & Roediger (2006), [When additional multiple-choice lures aid versus hinder later memory](https://doi.org/10.1002/acp.1239), *Applied Cognitive Psychology* 20(7), 941–956. That primary result is **unverified here**. Karpicke also reviews cross-format benefits that challenge strict matching. **Moderate** for checking both directions and later learning. The author reviews work he coauthored. NSF, IES and McDonnell Foundation support. External review status unverified.
- **A. C. Butler, J. D. Karpicke & H. L. Roediger III (2007). [The effect of type and timing of feedback on learning from multiple-choice tests](https://doi.org/10.1037/1076-898X.13.4.273).** *Journal of Experimental Psychology: Applied* 13(4), 273–281. Full peer-reviewed article. Two controlled experiments with 48 and 40 Washington University undergraduates used prose passages, six-choice questions and delayed cued recall. Feedback reduced later production of incorrect options from .20 to .09 and .26 to .13 respectively (pp. 276, 278). **Moderate** for controlling feedback and checking later errors. Count was fixed. IES and McDonnell Foundation support.
- **C. D. Morris, J. D. Bransford & J. J. Franks (1977). [Levels of processing versus transfer appropriate processing](https://doi.org/10.1016/S0022-5371%2877%2980016-9).** *Journal of Verbal Learning and Verbal Behavior* 16(5), 519–533. Journal study, checked through Karpicke and [ADR-0003](../decisions/0003-objective-exam-marks-per-minute.md) only. Overlap in processing motivates practising the assessed skill. **None** for a specific k. Original conditions and sample unverified.

### Generated distractors

- **W. Feng, J. Lee, H. McNichols, A. Scarlatos, D. Smith, S. Woodhead, N. Ornelas & A. Lan (2024). [Exploring automated distractor generation for math multiple-choice questions via large language models](https://doi.org/10.18653/v1/2024.findings-naacl.193).** *Findings of NAACL*, 3067–3082. Peer-reviewed conference paper, [abstract](https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2024.findings.xml#L5190-L5203) and [code documentation](https://github.com/umass-ml4ed/prompt_distractor_generation_NAACL/tree/55776117edbf66bfee862752608640f660921d8b). Prompting and fine-tuning produced mathematically valid distractors but struggled to anticipate common errors. Private data, two authors affiliated with Eedi. **Moderate** for checking plausibility separately from validity.
- **A. Scarlatos, W. Feng, D. Smith, S. Woodhead & A. Lan (2024). [Improving automated distractor generation for math multiple-choice questions with overgenerate-and-rank](https://aclanthology.org/2024.bea-1.19/).** *BEA workshop*, 222–231. [Workshop abstract](https://github.com/acl-org/acl-anthology/blob/164f196641213b986f321609563f6054322167ef/data/xml/2024.bea.xml#L259-L270) and [author repository](https://github.com/umass-ml4ed/distractor-ranking-BEA/tree/79fd0c81dae858c9f3bae99a6e4bb8f64253eb45). Ranking improved alignment with human distractors, though teachers still preferred human options. **Weak** for choosing a count. Authors overlap with Feng et al. Sample sizes and review process unverified.
- **Y. Lee, S. Kim & Y. Jo (2025). [Generating plausible distractors for multiple-choice questions via student choice prediction](https://doi.org/10.18653/v1/2025.acl-long.1154).** *ACL*, 23669–23692. Peer-reviewed conference study, [full-text transcription](https://github.com/xiaohuiyan/AgentExp/blob/2951ae112d305777d7b53bb935af19dc96ee602b/papers/ACL-2025/2025.acl-long/2025.acl-long.1154.md), Table 5 and Appendix B.4. Trained using Korean platform choice rates. In a 40-question computing study with 15 college students, the preference-trained model’s options attracted 86 selections (45 + 14 + 27) against GPT-4o’s 45 (14 + 5 + 26). Multiple selections were possible and versions with and without the key were combined. Invalid generations remained. Elice, one author’s affiliation, provided proprietary data and support alongside Korean government funding. **Moderate** for generator differences, **weak** for transfer to single-choice practice without pooled training data.

### Option-count reviews and content differences

**Access on 16 December 2026.** The [independent reviewer](https://github.com/Mosaic-Labs-Dev/vanilla/pull/409#pullrequestreview-6366040808) located the ERIC and PubMed abstracts and the open BMC article. The following assessment uses those reports and the earlier evidence summaries. Requests to the publication sites returned HTTP 403 in this checkout. Only the public datasets above were reanalysed here.

- **M. C. Rodriguez (2005). [Three options are optimal for multiple-choice items: A meta-analysis of 80 years of research](https://doi.org/10.1111/j.1745-3992.2005.00006.x).** *Educational Measurement: Issues and Practice* 24(2), 3–13. [ERIC title search](https://eric.ed.gov/?q=%22Three+Options+Are+Optimal%22). The synthesis favours three alternatives for test construction. Covering more material within a testing period is a reason to compare three. **Moderate** for the comparison, **weak** for predicting later learning. Study-level effects after removing particular distractors were not independently checked.
- **R. Vyas & A. Supe (2008). [Multiple choice questions: A literature review on the optimal number of options](https://pubmed.ncbi.nlm.nih.gov/19004145/).** *National Medical Journal of India* 21(3), 130–133. The review favours three options. **Weak** for the present decision. The recommendation does not quantify individual learning time or transfer to later exams. No pooled estimate from this review is assumed.
- **Loudon & Macias-Muñoz (2018). [Item statistics derived from three-option versions of multiple-choice questions are usually as robust as four- or five-option versions: implications for exam design](https://doi.org/10.1152/advan.00186.2016).** *Advances in Physiology Education* 42(4), 565–575. [PubMed 30192185](https://pubmed.ncbi.nlm.nih.gov/30192185/). Each question was tested with three, four and five options. Quantitative items more often gained discrimination with additional choices, with a very small effect. **Moderate** for testing differences by content, **weak** for a universal count. Compare quantitative and other items separately. This finding cannot establish that adding an option helps an individual learn. The homeostasis data above come from a separate investigation.
- **F. M. Lord (1977). [Optimal number of choices per item: A comparison of four approaches](https://doi.org/10.1111/j.1745-3984.1977.tb00026.x).** *Journal of Educational Measurement* 14(1), 33–38. [Bibliographic record](https://github.com/hyemin20/SSM24_JEM/blob/0d6c1e368fb17df8112f700c0e9015729a738116/data/2_345%281970-1979%29.csv#L17) lacks an abstract. Haladyna et al. discuss a theoretical argument for two after elimination. The issue’s suggestion that Lord sometimes favours more is unconfirmed. **None** for a numerical choice here.
- **K. Sridharan & G. Sivaramakrishnan (2025). [Less is more? A systematic review and network meta-analysis on MCQ option numbers](https://doi.org/10.1186/s12909-025-08026-5).** *BMC Medical Education* 25, 1430. [Open full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC12532923/). The available summary of the network meta-analysis reports 46 mostly observational studies across school and higher education, faster and easier three-choice items versus five, no significant discrimination or reliability differences and very low certainty. Absence of a significant difference cannot establish equivalence or provide B3 seconds.
