# Can a practice question match a reserved exam part in difficulty?

[Research #401](https://github.com/Mosaic-Labs-Dev/vanilla/issues/401) · [C32](../parameters.md#c32) · [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md)

**[Proposed for human review in #415](https://github.com/Mosaic-Labs-Dev/vanilla/issues/415).** Check the work the learner must do before using an isomorph. Give the variant its own [C4](../parameters.md#c4) estimate. Leave its actual difficulty relative to the source **unknown**. The evidence below supports neither a numerical cutoff on model ratings nor a variance to add to each estimate.

## What would pass C32 before practice?

For [#100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100), the proposed test concerns *intended* difficulty. It is **team judgement, unverified**. Keep the planned primary tag, rubric, printed mark and [C31](../parameters.md#c31) checks separate.

1. Compare the full original part, including required context and figures, with the completed candidate. Match the [exam format](../decisions/0003-objective-exam-marks-per-minute.md) and, for multiple choice, the original option count ([A1](../parameters.md#a1)). A change fails this comparison even if marks match. This sets no general default for [#385](https://github.com/Mosaic-Labs-Dev/vanilla/issues/385).
2. Using the [student's model](../decisions/0016-extraction-on-students-own-model.md), compare worked solutions for each assessed skill. Require the same operations and dependencies, representation changes, precision demands and amount of help. Check for shortcuts introduced by new numbers, omitted steps, added hints and implausible distractors. Require reasons grounded in both questions. For example, giving a formula the learner previously had to retrieve removes a step even if the numerical calculation remains the same.
3. Pass only when the comparison supports every requirement. Withhold the candidate if any requirement fails or the evidence is incomplete, contradictory or unavailable. Never show the reserved original as a fallback. Keep source material and solutions out of learner-visible output, including [visible tool arguments](../decisions/0080-question-spec.md). If private comparison is unavailable, skip the candidate. Model judgements can vary and share errors with the generator. The check adds model work and may withhold usable practice.

Passing means the comparison found no change in demands. Estimate the finished variant under [ADR-0010](../decisions/0010-student-model-irt.md), without copying a source rating or changing the [selector's typical exam reference](../../packages/core/src/selector/score.ts). A missing rating stays missing until estimated. No adjustment to ability uncertainty, marking confidence or timed-paper weight follows.

## What the available data can test

At [3aae6e5](https://github.com/Mosaic-Labs-Dev/vanilla/tree/3aae6e5), [extraction](../../packages/core/src/extraction/past-papers.ts) keeps a shortened ask and allocates shares from marks and tags independently of difficulty. [#402](https://github.com/Mosaic-Labs-Dev/vanilla/issues/402) covers full text. [#406](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406) concerns permission to retain it. This proposal assumes authorised access only. The [synthetic geometry fixture](../../packages/core/test/fixtures/geometry/README.md) has no paired outcomes. The [simulator](../../packages/sim/src/experiment.ts) draws one true and one estimated difficulty per map item. Its [C41](../parameters.md#c41) noise cannot tell us the spread of variants within that item. The [queue](../../packages/core/src/queue/types.ts) has a nullable point estimate separate from the authored spec. The [IRT update](../../packages/core/src/model/irt.ts) requires an estimate and integrates over ability, with difficulty held fixed.

### Check on paired public questions

Zhongzhou Chen & Spencer Moore (2025–26), *Torque Balance On a Rod*, [numerical bank](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/blob/637ac4107a4b5a74efdd15db17f40371eea16619/PHY%20I%20Mechanics/9_Rotational%20Motion/PHY1-RM-TBOR-11112025/PHY1-RM-TBOR-11112025.yaml) and [multiple-choice conversion](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/blob/637ac4107a4b5a74efdd15db17f40371eea16619/PHY%20I%20Mechanics/9_Rotational%20Motion/PHY1-RM-TBORMC-11102026/PHY1-RM-TBORMC-11102026.yaml). Public introductory physics materials, [CC BY-NC 4.0](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/blob/637ac4107a4b5a74efdd15db17f40371eea16619/LICENSE), accessed 2026-12-16. The [project](https://github.com/Zhongzhou/ESTELA-physics-problem-bank/tree/637ac4107a4b5a74efdd15db17f40371eea16619) credits NSF and Gates Foundation support and describes difficulty matching as subjective.

I selected this family because the conversion names its source. All 30 ID pairs share titles, figure filenames and one-point weights. Every numerical answer became a choice among seven. Model the former as free response. At ability equal to difficulty, [A1](../parameters.md#a1) and the IRT formula then give 1/2 versus 1/7 + (6/7) × 1/2 = 4/7 chance correct. **Strong for the metadata difference, none for actual performance.** The conversion deliberately changes format and should fail the proposed comparison. The count uses no student data or image comparisons. It cannot estimate how often a generator drifts.

Run with Python 3 and PyYAML in the directory containing the two linked files.

```python
import yaml
from collections import Counter

def bank(stem, kind):
    with open(stem + ".yaml", encoding="utf-8") as f:
        rows = yaml.safe_load(f)["questions"]
    index = {row[kind]["id"]: row[kind] for row in rows}
    assert len(rows) == len(index)
    return index

a = bank("PHY1-RM-TBOR-11112025", "numerical")
b = bank("PHY1-RM-TBORMC-11102026", "multiple_choice")
assert a.keys() == b.keys()
print(Counter((a[i]["points"], b[i]["points"], a[i]["title"] == b[i]["title"],
               a[i]["figure"] == b[i]["figure"], len(b[i]["answers"])) for i in a))
# Counter({(1, 1, True, True, 7): 30})
```

## What the timed attempt can tell us

Suppose the original has difficulty b, the practice variant b + d and the learner's effective ability changes by h between practice and the timed sitting. For a single skill with the same format, guessing floor and positive discrimination, the [IRT model](../../packages/core/src/model/irt.ts) takes the difference between ability and difficulty.

- Practice uses θ − b − d.
- The later original uses θ + h − b.

The difference is h + d. Even knowing both probabilities exactly would leave learning, forgetting or a change in conditions indistinguishable from difficulty drift without an independent constraint on h. One response per question adds sampling noise. Holding ability fixed by assumption would remove that ambiguity, but a correct answer and a miss still give no finite estimate of both free difficulties by maximum likelihood. Each observation favours moving its own difficulty without bound, down for a success and up for a miss. [#155](155-question-difficulty.md#what-one-learner-can-tell-us) covers the ability scale.

To reproduce from the repository root with Node 24, compare a harder variant at constant ability to equal questions with learning. The inputs use [IRT test settings](../../packages/core/test/irt.test.ts) and [#155's unit shift](155-question-difficulty.md#what-one-learner-can-tell-us) as illustrations only.

```sh
node --import tsx --conditions=development --input-type=module <<'JS'
import { chanceCorrect, updateAbilityWith } from "./packages/core/src/model/irt.ts";
const prior = {mean: 0, uncertainty: 1.5};
for (const guessing of [0, 1/4]) {
  const q = difficulty => ({difficulty, discrimination: 1, guessing});
  for (const [ability, variant] of [[0, 1], [-1, 0]]) {
    console.log(guessing, chanceCorrect(ability, q(variant)), chanceCorrect(0, q(0)));
  }
  console.log(chanceCorrect(0.5, q(0)) - chanceCorrect(0.5, q(1)),
    (1 - guessing) * Math.tanh(1/4));
  for (const b of [0, 1]) {
    console.log(b, updateAbilityWith(prior, q(b), 1).mean, updateAbilityWith(prior, q(b), 0).mean);
  }
}
JS
```

Both histories give the same practice and timed success probabilities of **0.2689 and 0.5000** for free text and **0.4517 and 0.6250** for four choices. Yet the difficulty supplied to the update matters. For a correct free-text response, assigning difficulty 0 instead of 1 moves the posterior mean to **0.7953** instead of **1.0876**. For a miss the corresponding means are **−0.7953** and **−0.5339**. These are conditional updates with the same prior, before learning. They illustrate the cost of misassigning difficulty. A correctly estimated harder variant need not cause that error.

## How to derive a tolerance if the missing evidence arrives

For binary responses at a common ability, with shared [discrimination](../parameters.md#c13) a > 0 and guessing floor g, the largest possible change in success probability for a true logit difference d is

```text
max over θ of |p(θ, b + d) − p(θ, b)| = (1 − g) tanh(a |d| / 4).
```

The logistic derivative is symmetric about zero and decreases with distance from zero. An interval of fixed width therefore captures its largest integral when centred on zero, at θ = b + d/2. Substituting that midpoint gives the formula. The example above checks it at a = d = 1, giving **0.2449** for free text and **0.1837** for four choices. Averaging over a common ability distribution cannot exceed the same bound.

For a justified maximum probability change ε in [0, 1 − g), invert this relation to get **|d| ≤ 4 atanh(ε / (1 − g)) / a**. For an all-or-nothing part worth m marks, a budget of M expected marks would give ε = M/m. This bounds the modelled change for that part alone. Partial credit, multiple skills, learning and exam-day impact need separate evaluation.

Two inputs are missing. First establish an acceptable loss against the [exam objective](../decisions/0003-objective-exam-marks-per-minute.md) with subject experts and test its consequences at matched study time in [simulation](../decisions/0055-simulate-before-shipping-selection-rules.md). Then verify that estimates bound **true** differences on comparable, independently calibrated pairs with known error. A candidate rule could require the entire prediction interval for d to lie inside the margin, with coverage justified and tested on unseen families. A small difference between two model ratings, a correlation or a failure to detect heterogeneity supplies neither input.

A wider distribution for difficulty would instead average the likelihood over plausible values of b. This needs a justified centre and spread, including any systematic error. Widening the [ability prior](../parameters.md#b1) changes a different quantity. If difficulty varies symmetrically around the learner’s ability, the mean chance stays at g + (1 − g)/2 by logistic symmetry while individual variants differ. Do not import a population variance or tune a new default here.

## How to check the proposal

- Before use, test [#100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100) with a fake model on a preserved solution, an extra hint, a changed format and unavailable source evidence. On new families, have subject experts independently judge both admitted and withheld candidates without seeing the model verdict. Compare against tags and marks alone. Record disagreements, unusable comparisons, repeated verdict changes and generation cost. This checks the screen's operation and expert agreement. Actual response difficulty remains unknown.
- After use, compare one learner's unaided first attempts with pre-answer forecasts. Record exposure, feedback, delay, timing, hints and marking conditions. Report the timed original separately, including cases never sat. A discrepancy prompts review only. Repeated variants share a source and one original result, so repeating that result as independent evidence would exaggerate precision.
- For forecasting across families, follow [#155](155-question-difficulty.md#proposed-comparison) and [proposed ADR-0079](../decisions/0079-evaluate-question-difficulty.md). Compare raw C4 with simple alternatives on later, disjoint families, using the same pre-answer state. Report coverage, calibration, paired log loss and uncertainty across sessions. Keep partial and multi-item evidence separate. Respect [no pooling](../decisions/0006-per-student-data-only.md). Sparse or unstable data leave C4 unchanged. [#246](https://github.com/Mosaic-Labs-Dev/vanilla/issues/246) concerns when to adjust forecasts. Even reliable improvements on later questions would not identify d for a particular pair.

## Evidence and limits

**Source access, 2026-12-16.** The citations below point to the original publications. I could read archived text of the Liu abstract, Molin and Madden, and the Chen poster. The arXiv and journal links were inaccessible here. The [full-text review](https://github.com/Mosaic-Labs-Dev/vanilla/pull/411#pullrequestreview-6365948143) supplies the Liu v2 PDF results and the comparison of variants in Westacott. I could not independently verify those readings or the fidelity of the archived text. Unreported ages, conflicts of interest and differences from final editions remain **unverified**.

### What supports comparison before use?

- **Naiming Liu, Leo Murch, Spencer Moore, Tong Wan, Shashank Sonkar, Richard Baraniuk & Zhongzhou Chen (2026). [Scalable Generation and Validation of Isomorphic Physics Problems with GenAI](https://arxiv.org/pdf/2602.05114v2).** Introductory physics preprint, three midterms, over 220 students. The [abstract page](https://arxiv.org/abs/2602.05114v2) describes testing 17 language models and identifying ambiguous variants. Its headline figures differ from the v2 PDF. The PDF reports **15 of 20 banks (75%)** with no statistically detectable difference in difficulty under an extended Fisher exact test. With only **5 to 20 responses per variant**, power to detect differences was low. A single changed response moves a variant's observed success rate by 5 to 20 percentage points. Failure to detect a difference leaves equivalence unresolved. Pearson correlations between model predictions and student performance ranged from **−0.372 to 0.537**. Some associations ran in the opposite direction, and even a positive correlation cannot bound the error for an individual pair. **Moderate for investigating ambiguity, weak for predicting difficulty.**
- **Zhongzhou Chen (2025). [Using ChatGPT to efficiently create large numbers of isomorphic assessment problems](https://github.com/Zhongzhou/LLM-Isomorphic-problem-creation/blob/b73ff27126968dde6f6e25b983d60ad206c2de45/Poster%20PERC%202025/Poster_IsomorphicProblems.pdf).** PERC poster, peer review unverified. This physics generation demonstration separates context, values, unknown and solution. Even the target variable can change. **Weak for choosing what to inspect** and no student outcomes. Shares an author with Liu and the bank above.
- **R. Westacott, K. Badger, D. Kluth, M. Gurnell, M. W. R. Reed & A. H. Sam (2023). [Automated Item Generation: impact of item variants on performance and standard setting](https://doi.org/10.1186/s12909-023-04457-0).** *BMC Medical Education* 23, 659, peer-reviewed journal. Four 50-question forms were taken by 2,218 final-year medical students across 12 UK schools. The abstract reports **20 of 50** item models with a difference in proportion correct **> 0.15** across variants. The results report **21 of 46** after exclusions using **≥ 0.15**. Both counts come from this study. The denominator and the treatment of equality both change, so the counts cannot be compared directly. For **7 of those 21** models the authors found no clear cause after comparing the variants. A check of visible demands could therefore miss consequential differences. School and form differences are entangled, so the seven cases cannot establish a miss rate for C32. **Moderate caution against assuming equal performance, weak for a tolerance.**

### What else could explain a difference?

- **François Molin, Carla Haelermans, Sofie Cabus & Wim Groot (2021). [Do feedback strategies improve students' learning gain? Results of a randomized experiment using polling technology in physics classrooms](https://doi.org/10.1016/j.compedu.2021.104339).** *Computers & Education* 175, 104339, peer-reviewed journal, §§3–4. Classes were randomised within six Dutch schools. The analysis covered 527 of 629 students, mean age 15.8. Two physics teachers independently reviewed the pairs for the same understanding. Teacher explanations, alone or following peer discussion, improved normalised gains on paired questions compared with hearing the correct answer alone (§3.1.2, Table 4). **Moderate evidence that feedback matters.** Aggregate analyses, exclusions and immediate classroom follow-up limit transfer to a later timed paper.
- **J. Madden, S. Pandita, J. P. Schuldt, B. Kim, A. S. Won & N. G. Holmes (2020). [Ready Student One: Exploring the predictors of student learning in virtual reality](https://arxiv.org/pdf/1910.10939v3).** Preprint, supported by Oculus Education. Randomised experiment with 172 undergraduates aged 18–24 learning Moon phases. The authors removed a same-topic pair judged non-isomorphic and report that removal did not significantly alter the results. Mean scores rose from 33.7% to 59.1% across instruction, without significant post-test differences between media (Fig. 3). **Weak for C32.** Randomisation concerned teaching media. It cannot separate form difficulty from learning.
- **Population calibration gives a counterexample to assuming inevitable ability bias.** [#401's abstract review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/401#issuecomment-7760785942) reports that [Lathrop & Cheng (2017), *Psychometrika*, doi:10.1007/s11336-016-9513-1](https://doi.org/10.1007/s11336-016-9513-1) found item parameter bias but little effect on person parameters when clone variation was ignored. The review also describes the multilevel family model of C. A. W. Glas & W. J. van der Linden (2003), [Computerized Adaptive Testing With Item Cloning](https://doi.org/10.1177/0146621603027004001), *Applied Psychological Measurement* 27(4), 247–261. These older journal studies concern fitting or modelling families across respondents. **Weak for a given C4 estimate.** Original findings, sample details and the first article's title and pages remain **unverified**. The historical motivation in [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md#sources), H. A. Simon & J. R. Hayes (1976), [The understanding process: problem isomorphs](https://doi.org/10.1016/0010-0285(76)90022-0), *Cognitive Psychology* 8(2), 165–190, is also **unverified here**. I draw no quantitative conclusion from it.
