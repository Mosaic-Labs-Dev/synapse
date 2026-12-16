# Expertise reversal and the lesson assistance factor (C63)

[#71](https://github.com/Mosaic-Labs-Dev/vanilla/issues/71) asks whether the assistance factor [C63](../parameters.md#c63), a(P) = exp(0.25 − 0.47 × P), can be set from evidence on how much a lesson or worked example helps at low against high prior knowledge, in a form that converts to logits.

**Recommendation, proposed pending human review.** Keep the current intercept and slope in [the tunables](../../packages/core/tunables.yaml) as an **unverified** sensitivity setting, not as a measured value. The evidence fixes the **direction** of expertise reversal well. It does not fix the size of a per-lesson multiplier, where the curve crosses 1, or how "low" and "high" prior knowledge map onto P. Two structural findings matter more than the number:

1. The evidence is about a **contrast between more and less assisted instruction** (for example worked examples against problem solving). C63 multiplies every lesson format by the same factor, so it can barely change which format is picked and cannot express a reversal between formats. Whether the factor should instead apply per format is a design choice, opened as a decision review in [#523](https://github.com/Mosaic-Labs-Dev/vanilla/issues/523) (see [Options](#options)).
2. Under the current model the factor rarely moves far from 1. For a never-taught item at the [A9](../parameters.md#a9) start, P depends on the item's difficulty, and across the middle 80% of difficulties a(P) runs from about 0.89 to 1.16 (see [What C63 does in the code](#what-c63-does-in-the-code)). That is a smaller spread than the open uncertainty in the lesson gain itself ([B20](../parameters.md#b20), [#68](https://github.com/Mosaic-Labs-Dev/vanilla/issues/68)), which is consistent with run 001's small sweep differences.

The simulator should keep sweeping the slope from 0 (no reversal) to 0.94 (double), as the different-learner world already does (`packages/sim/src/students.ts`). These are sensitivity bounds, not empirical bounds.

## What C63 does in the code

- The selector ([`score.ts`](../../packages/core/src/selector/score.ts), `lessonGain`) scores a lesson's ability gain as B20 × m_f × a(P) × focus, where m_f is the format multiplier ([B23](../parameters.md#b23)) and P is the chance of a right answer on the exam question at the current ability (`abilityChance`, without forgetting).
- The simulator's selector-side update ([`simulate.ts`](../../packages/sim/src/simulate.ts), the belief update after a pick) applies the same factor to the ability mean after a lesson. So C63 shapes both which item is taught next and what the selector believes after teaching.
- Lessons are only offered for untaught items, and an untaught item is always taught before it is practised (`candidatesFor` in `score.ts`). The selector never compares "teach this item" against "practise this item instead". C63 only changes how a lesson on one item ranks against other picks.
- a(P) does not depend on the format, so within one item every lesson format is scaled by the same factor. Because the projection is non-linear in the gain, the ranking of formats can shift slightly, but the factor cannot make a less assisted format win at high P.
- For an untaught item at the A9 start (θ = 0) and the C13 slope of 1, P = logistic(−b), where b is the item's difficulty. With b drawn from a standard normal, as in the simulator's experiments:

| Item difficulty b | P | a(P) |
|---:|---:|---:|
| −2 | 0.88 | 0.85 |
| −1 | 0.73 | 0.91 |
| 0 | 0.50 | 1.02 |
| 1 | 0.27 | 1.13 |
| 2 | 0.12 | 1.21 |

  Between the 10th and 90th percentile of b (±1.28), a(P) runs from 0.89 to 1.16. Thompson sampling ([ADR-0053](../decisions/0053-pick-by-sampling-uncertainty.md)) widens the P actually used, because it samples θ from the belief. Anything else that moves an untaught item's mean (placement, correlated abilities) would widen it too.
- So under A9, the factor mostly encodes "teaching an easy item gains less" rather than "teaching a student who already knows more gains less". The expertise reversal literature is about the second. The element-interactivity account (source 3) gives some support to the first as well: for a given learner, material that is simple relative to what they know benefits less from guidance.

## Sources

Read 2026-12-16 unless stated.

### 1. Tetzlaff, Simonsmeier, Peters & Brod (2025), meta-analysis

Tetzlaff, L., Simonsmeier, B. A., Peters, T., & Brod, G. (2025). A cornerstone of adaptivity: a meta-analysis of the expertise reversal effect. *Learning and Instruction*, 98, 102142. [doi:10.1016/j.learninstruc.2025.102142](https://doi.org/10.1016/j.learninstruc.2025.102142), [open copy](https://www.pedocs.de/volltexte/2026/34113/pdf/Learn_and_Instr_2025_Tetzlaff_u.a._A_cornerstone_of_adaptivity.pdf).

- **Type and quality:** peer-reviewed meta-analysis. 60 experimental studies, 176 effect sizes (88 per prior-knowledge level), 5,924 participants. Egger's tests found no sign of publication bias (z = 0.568, p = .57 for low; z = 0.299, p = .77 for high). Heterogeneity is high (I² = 90.87% and 87.55%).
- **Found:** high against low assistance gave d = 0.505 [0.260, 0.750] for learners with low prior knowledge and d = −0.428 [−0.647, −0.209] for learners with high prior knowledge. The interaction (difference of the two) is d = 0.971 [0.631, 1.312] (§7.2).
- **What "assistance" means:** any change to instruction or task intended to make processing easier (§2), for example annotated against plain graphics. It is broader than worked examples against problem solving.
- **What "prior knowledge" means:** mostly a median split on a knowledge measure, or assumed from grade level or field of study (§§2, 6). Groups are relative within each study, not points on an absolute scale. For high prior knowledge, how it was assessed was a significant moderator; grade-level contrasts gave the largest reversals (§7.3).
- **Moderators:** educational level mattered for both groups; for novices, higher-education effects were among the largest. Subject moderated only the novice effect, with humanities and language weakest (§7.3). Retention against transfer and test delay are not reported as moderators in the text read.
- **Crossover:** the authors describe the interaction as ordinal in part of the data and note that a crossover point could only be estimated if the relationship were linear; they do not estimate one (§8). They name dichotomising a continuous prior-knowledge measure as a likely source of heterogeneity (§8.2).
- **Limitations (§8.2):** few studies per moderator level, confounded moderators, dichotomised predictors, and no test between the explanations offered for the asymmetry.
- **Fit for Synapse and rating:** **strong** for the direction (assistance helps novices and can hurt more knowledgeable learners). **Weak** for any per-lesson multiplier: d is a standardised difference in post-test scores between two kinds of instruction over a whole study, not the gain of one lesson against no lesson, and the groups carry no calibrated P.

### 2. Kalyuga (2007), review

Kalyuga, S. (2007). Expertise reversal effect and its implications for learner-tailored instruction. *Educational Psychology Review*, 19, 509–539. [doi:10.1007/s10648-007-9054-3](https://doi.org/10.1007/s10648-007-9054-3).

- **Type and quality:** peer-reviewed narrative review of the author's group's experiments and related aptitude–treatment research. Not a systematic search; many studies are by the same group.
- **Found:** for worked examples against problem solving, the review's table gives effect sizes (novices / experts / difference) such as 0.90 / 0.23 / 0.67 and −0.26 / −0.75 / 0.49 (Kalyuga et al. 2001, two experiments), 1.20 / −0.36 / 1.56 (Kalyuga & Sweller 2004) and 0.91 / −0.31 / 1.22 (Tuovinen & Sweller 1999). Two of these are ordinal: in one, both groups did better with problem solving, only less so for novices. Tailoring instruction with a rapid first-step diagnostic gave knowledge-gain effect sizes of 0.46 (Kalyuga & Sweller 2004) and 0.55 (Kalyuga & Sweller 2005) against non-adapted instruction.
- **Expertise:** treated as task-specific and changing during learning, to be tracked dynamically, which matches a per-item P better than a fixed learner trait. The experiments themselves still mostly use median splits.
- **Quantities:** no crossover level and no per-lesson gain; results are post-test differences over whole training sequences.
- **Fit and rating:** **moderate** for direction and for tracking expertise per task; **none** for a magnitude on our scale. Effect sizes were read from the review, not from the primary papers (**unverified** against the originals).

### 3. Chen, Kalyuga & Sweller (2017), theory paper, and a follow-up experiment

Chen, O., Kalyuga, S., & Sweller, J. (2017). The expertise reversal effect is a variant of the more general element interactivity effect. *Educational Psychology Review*, 29, 393–405. [doi:10.1007/s10648-016-9359-1](https://doi.org/10.1007/s10648-016-9359-1), [repository copy](https://repository.lboro.ac.uk/articles/The_expertise_reversal_effect_is_a_variant_of_the_more_general_element_interactivity_effect/12052695).

- **Type and quality:** peer-reviewed theory paper with a summary of the authors' earlier experiments (Chen, Kalyuga & Sweller 2015, *Journal of Educational Psychology*, 107, 689–704).
- **Claim:** whether guidance helps depends on element interactivity, the number of elements a learner must process together. More expertise lowers element interactivity for the same material. So the same lesson can help a novice and hurt an expert, and for one learner it can help on complex material and hurt on simple material.
- **Experiment (manuscript, read for the numbers):** [Relations between the worked example and generation effects on immediate and delayed tests](https://repository.lboro.ac.uk/articles/journal_contribution/Relations_between_the_worked_example_and_generation_effects_on_immediate_and_delayed_tests/12052686) (Chen, Kalyuga & Sweller; the published venue and year are **unverified**, the copy read is a manuscript). Secondary-school trigonometry in China, Year 10 (novices, 44 analysed) and Year 11 (more knowledgeable, 50 analysed). On the complex material, mean % correct on the immediate test was:
  - Year 10: worked examples 22.1, problem solving 11.1 (d = 0.87).
  - Year 11: worked examples 76.7, problem solving 82.7.
  - The expertise × guidance interaction was small (ηp² = .046). On the simple formulae, Year 11 did better without guidance (d = 0.59). On the one-week delayed test, Year 10 also did better without guidance on the formulae (d = 0.83); the Year 11 delayed test had low reliability (α = .29).
- **Converted, as an illustration only:** taking the logit of each group mean, guidance moved the complex-material score by about +0.8 logits at about 15% correct and about −0.4 logits at about 80% correct. This is a logit of a group mean, not a mean of individual logits, and a contrast between two formats, not a lesson's gain. It shows the sign change happening within the range of P the selector sees.
- **Fit and rating:** **moderate** for the claim that the benefit of guidance depends on how complex the material is relative to the learner, which is close to what P combines; **weak** for any number (one study, two classes, one subject).

### 4. Salden, Aleven, Schwonke & Renkl (2010), adaptive fading in a tutor

Salden, R. J. C. M., Aleven, V., Schwonke, R., & Renkl, A. (2010). The expertise reversal effect and worked examples in tutored problem solving. *Instructional Science*, 38, 289–307. [doi:10.1007/s11251-009-9107-8](https://doi.org/10.1007/s11251-009-9107-8).

- **Type and quality:** peer-reviewed; one lab and one classroom experiment with the Geometry Cognitive Tutor.
- **Found (abstract):** worked examples that faded adaptively, by each student's performance, led to better learning than examples faded on a fixed schedule, in both experiments. A secondary analysis of the lab study (Otieno et al. 2011, [CogSci proceedings](https://escholarship.org/uc/item/27j4x4r8)) describes 57 German Year 9–10 students in three groups of 19 and cites d = .49 (immediate) and .59 (delayed) for adaptive against non-adaptive fading. Those d values were not read in the primary paper (**unverified**), and the exact fading rule was not visible in the copies read.
- **Fit and rating:** **moderate** that per-student, per-step adaptation of assistance pays off in a tutor like ours; **none** for C63's magnitude. It bears more on the fading schedule ([#403](https://github.com/Mosaic-Labs-Dev/vanilla/issues/403), [#423](https://github.com/Mosaic-Labs-Dev/vanilla/issues/423)) than on a lesson multiplier.

### Sources from the issue not used for a number

Sweller's and Renkl's wider work on worked examples is represented here through the reviews above (sources 2 and 4). None of the sources reports the gain of a single lesson against no lesson at a known chance of success, which is what C63 multiplies.

## Why the evidence cannot set the number

- **Wrong comparison.** The studies compare two kinds of instruction. C63 multiplies the gain of one lesson against no lesson. Turning a between-format d into a within-format multiplier needs the conversion rule [C61](../parameters.md#c61), which is team judgement, with its own research issue ([#370](https://github.com/Mosaic-Labs-Dev/vanilla/issues/370)).
- **No position on P.** "Low" and "high" are relative splits within each study. Mapping them to P = 0 and P = 1 is a judgement call; mapping them to, say, the 25th and 75th percentile of P would make the slope roughly twice as steep.
- **No crossover.** Neither the meta-analysis nor the reviews estimate where the advantage changes sign. The current curve crosses 1 at P ≈ 0.53, which is a consequence of the conversion, not a finding.
- **Contrast, not level.** Even the clearest single study (source 3) gives a contrast between formats in a small sample.

## Can it be learned instead?

The row's per-student fit (lesson outcomes at several P) has the same problem as B20 ([#68](https://github.com/Mosaic-Labs-Dev/vanilla/issues/68)): without an answer before the lesson, a first answer after it measures a level, not a gain. Fitting a slope needs either answers before and after lessons on the same item, or a design where comparable items at different P get different formats. Within one student, untaught items at different P differ in difficulty and topic as well, so the fit would confound expertise with item properties. Until there are measured pre- and post-lesson answers, the slope should stay a prior with a wide sweep.

## Options

These are options, not a decision.

1. **Keep the current form and values, marked unverified.** No code change. Sweep the slope from 0 to 0.94. Cheapest; the factor's effect is small under A9.
2. **Make the assistance factor per format.** Apply the reversal to the contrast the evidence measures: more assisted formats (worked example, video) lose more of their advantage as P rises than less assisted ones (faded worked example, and practice with feedback once an item is taught). This changes ADR-0066's form and needs a new ADR and a selector change. It interacts with the fading-schedule work (#403, #423) and with whether lessons stay mandatory for untaught items.
3. **Drop the factor (slope 0) and rely on a post-lesson level.** If B20 becomes a target level (option 2 in the [#68](https://github.com/Mosaic-Labs-Dev/vanilla/issues/68) research), a student already above the target gains nothing from a lesson, so a reversal-like effect follows from the form, as in the simulator's evidence world (`lessonTargetLogit` in `simulate.ts`).

Options 2 and 3 are design changes, opened as a decision review in [#523](https://github.com/Mosaic-Labs-Dev/vanilla/issues/523).

## Unverified

- The effect sizes in source 2 were read from the review's table, not the primary papers.
- The published venue and year of the source 3 experiment.
- The d values and the fading rule of source 4 (read second hand in Otieno et al. 2011).
- The mapping of "low" and "high" prior knowledge to P, the intercept, the slope and the crossover at P ≈ 0.53.
- Whether run 001's differences between no, baseline and double reversal (4.71, 4.58 and 4.65 marks on 16 matched students; [run 001 sweeps](../evidence/simulator-run-001/report-sweeps.md)) exceed simulation noise; the sweep rows report no paired interval.
