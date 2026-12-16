# ADR-0066: Learning gain for each question and teaching format depends on the student's current ability, with research-based starting values

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B20](../parameters.md#b20) (changed), new rows [B22](../parameters.md#b22), [B23](../parameters.md#b23), [C61](../parameters.md#c61), [C62](../parameters.md#c62), [C63](../parameters.md#c63)

## Context

The score needs to know how much a question or lesson raises ability ([ADR-0051](0051-score-by-change-in-exam-day-marks.md), [ADR-0065](0065-teaching-and-switching-cost-time.md)). So far there was one learning step δ for any question ([B9](../parameters.md#b9)) and one guessed lesson gain for any lesson ([B20](../parameters.md#b20)). A quick check in ADR-0065 showed that how often untaught items get picked depends strongly on the lesson gain. The formats chosen for the first version are:

- **Questions:** worded (short answer, numbers or expressions), multiple choice, open-ended, drawing on paper with a self-check, and memorisation cards.
- **Teaching:** text, text with a code-rendered image, Manim video, worked example, and faded worked example.

Research reports effects as differences between groups of students on a later test (Hedges' g or Cohen's d). The score needs a gain in ability per use, in logits. No study measures that directly, so turning one into the other is a judgement call. This ADR makes the judgement explicit and lets each student's own answers correct it.

## Decision

- **Each format gets a multiplier** on a reference gain, scaled by ability as set out below:
  - questions: gain = δ ([B9](../parameters.md#b9)) × the format's multiplier ([B22](../parameters.md#b22));
  - lessons on an untaught item: gain = text-lesson gain ([B20](../parameters.md#b20)) × the format's multiplier ([B23](../parameters.md#b23)).
- **Each multiplier starts from the research below, with an uncertainty, and is fitted per student.** Each is a log-normal prior, updated from how this student's answers change after each format is used. With little data it stays near the prior.
- **Conversion rule ([C61](../parameters.md#c61), a judgement call):** multiplier = exp(g ÷ 2) for an effect measured within the same studies. Differences between formats that come from *different* studies are halved again, because they are confounded by everything else that differed. A median from a single research group's lab studies is quartered. The halving reflects that effects on a final test pool many uses and are inflated by lab conditions and publication bias. The exact factors are **not evidence**.
- **The anchor values stay guesses.** δ = 0.1 logits ([B9](../parameters.md#b9), from Koedinger et al. 2023). The text-lesson gain is 3δ = 0.3 logits ([B20](../parameters.md#b20)): no study measures the gain from a first lesson on a new item in this form.


### Gain depends on ability

- **The gain depends on the student's current chance of getting the item right now, P = A × R(now) ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)), not only on the format.** Two findings drive this:
  - **Questions help most when retrieval succeeds.** Without feedback, practice tests gave no reliable benefit when students got 50% or less right at first (g = 0.03), some at 51–75% (g = 0.29), and the most above 75% (g = 0.56). With feedback the benefit held regardless (g = 0.73) (Rowland 2014). Every Synapse question gives feedback. So a correct answer earns the full question gain, and a wrong answer followed by feedback earns a fraction of it ([C62](../parameters.md#c62)): **question gain = δ × m_f × (P + (1 − P) × c)**, where c is that fraction.
  - **Teaching helps novices and can hurt experts (expertise reversal).** Across 60 studies, high-assistance teaching such as worked examples beat low-assistance teaching for students with little prior knowledge (d = 0.505), and the reverse held for students with a lot (d = −0.428) (Tetzlaff et al. 2025; Kalyuga 2007). So lessons get an **assistance factor that falls as P rises ([C63](../parameters.md#c63))**: **lesson gain = text-lesson gain × m_f × a(P)**, with a(P) = exp(0.25 − 0.47 × P). Through the conversion rule (C61), that is about 1.28 when P is near 0 and 0.80 when P is near 1. Mapping "low and high prior knowledge" in those studies onto P is a **judgement call**.
  - Faded worked examples sit between the two: each faded step is a small retrieval. Fading more steps as P rises is the expected design. The exact schedule is **open**.
- **Uncertainty in ability is accounted for.** The gain is computed at the ability drawn for each pick ([ADR-0053](0053-pick-by-sampling-uncertainty.md)), so over many picks it averages over the whole posterior. Where the planner needs an expected value, it averages the gain over the posterior directly (a few-point quadrature). An item we know little about therefore gets a gain that blends "novice" and "expert" cases, weighted by how likely each is.
- **What emerges:** a never-taught or weak item favours a lesson or worked example; an item the student mostly knows favours a practice question; and an item with wide uncertainty is often tested first, which also tells us which case it is.

### Questions (multiplier on δ)

| Format | Prior multiplier | Uncertainty (log-sd) | Evidence |
|---|---|---|---|
| Worded (short answer, numbers, expressions) | 1.0 (reference) | — | Practice tests beat restudy, g = 0.51; short-answer tests g = 0.48 (Adesope et al. 2017) |
| Multiple choice | 0.9 | 0.3 | MCQ g = 0.70 against short answer 0.48 in one meta-analysis, but from different studies. Another found recall beat recognition (high-exposure set: cued recall 0.72, recognition 0.36; Rowland 2014). Conflicting, so slightly below 1: exp((0.36 − 0.72) ÷ 4) ≈ 0.9 |
| Memorisation card (cued recall) | 1.0 | 0.2 | Cued recall g = 0.58 (Adesope et al. 2017) |
| Open-ended (explain or recall freely) | 1.1 | 0.3 | Free recall g = 0.62 (Adesope et al. 2017), (0.62 − 0.48) ÷ 2 ÷ 2 ≈ 0.04 → about 1.04; prompted self-explanation g = 0.55 against other study methods (Bisra et al. 2018) nudges it up to 1.1 (judgement) |
| Drawing on paper, then self-check | 1.0 | 0.5 | Learner-made drawings g = 0.69 overall, but 0.22 on transfer (Cromley et al. 2020); our version is self-marked retrieval with no direct evidence, so a wide prior |

**Plainly:** research does not separate the question formats reliably, apart from a hint that recognition (multiple choice) helps less than recall. They all start near one practice question's worth, and the student's own data decides.

### Lessons (multiplier on the text-lesson gain, before the assistance factor)

| Format | Prior multiplier | Uncertainty (log-sd) | Evidence |
|---|---|---|---|
| Text | 1.0 (reference) | — | Anchor is a guess ([B20](../parameters.md#b20)) |
| Text with a code-rendered image | 1.4 | 0.4 | Words with pictures beat words alone, median d = 1.35 over 13 comparisons (Mayer 2023). These are lab studies from one research group, so quartered: exp(1.35 ÷ 4) ≈ 1.4 |
| Manim video | 1.6 | 0.5 | Video replacing other teaching g = 0.28 (Noetel et al. 2021), on top of the image multiplier: 1.4 × exp(0.28 ÷ 2) ≈ 1.6 |
| Worked example | 1.3 | 0.3 | Worked examples g = 0.48 in maths (Barbieri et al. 2023): exp(0.48 ÷ 2) ≈ 1.3. The comparisons were mostly other practice, not text lessons, so the step to "against text" is a judgement |
| Faded worked example | 1.4 | 0.4 | Atkinson et al. (2003), experiment 1, reported better near and far transfer than example–problem pairs. Both experiments in Renkl et al. (2000) found a near-transfer advantage over pairs but no reliable far-transfer advantage. The account of Renkl et al. (2002), experiment 3, reports a far-transfer advantage over pairs. [Evidence and access limits](../research/403-fading-schedule.md#direction-and-prompts). Worked example × 1.1 remains a judgement ([#577](https://github.com/Mosaic-Labs-Dev/vanilla/issues/577)). |

- **Time is counted separately.** A video may teach more per use but take longer and cost more to make ([ADR-0058](0058-expected-time-per-question.md), [ADR-0065](0065-teaching-and-switching-cost-time.md)). The score picks by marks per minute, so a higher multiplier does not mean a format is always chosen.
- **Focus still applies.** Low focus lowers every gain the same way ([ADR-0060](0060-detect-fatigue-from-own-baseline.md)).

## Alternatives considered

- **Fixed multipliers that ignore ability:** contradicts the expertise reversal and retrieval-success findings; a lesson would look as useful to a student who already knows the item as to one who doesn't.
- **One gain for every format:** ignores evidence that pictures, video and worked examples teach more than text alone.
- **Use the effect sizes directly as logit gains:** effects on a final test pool many uses, so taking them as the gain from one use would overstate it many times over.
- **Fixed multipliers, not fitted:** the evidence is mostly from other subjects and lab settings. Each student's data should be able to override it.

## Consequences

- With ability in the gain, the choice between teaching and testing an item comes out of the score, with no rule such as "teach when not confident".
- The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) should rerun the ADR-0065 check with these priors, and test a student model whose true multipliers differ from the priors, to see that fitting recovers them.
- Fitting needs, for each use: the format, the item, and the student's next answers on that item. These are already logged for the student model.
- In one meta-analysis, adding self-explanation prompts to worked examples lowered the effect (Barbieri et al. 2023). So worked examples start without such prompts.

## Sources

- Rowland (2014). The effect of testing versus restudy on retention: a meta-analytic review of the testing effect. *Psychological Bulletin*, 140(6), 1432–1463. https://doi.org/10.1037/a0037559 (g = 0.50 overall; without feedback, benefit rises with initial success: 0.03 at ≤50%, 0.29 at 51–75%, 0.56 above 75%; with feedback 0.73; recall beat recognition)
- Tetzlaff, Simonsmeier, Peters & Brod (2025). A cornerstone of adaptivity: a meta-analysis of the expertise reversal effect. *Learning and Instruction*, 98, 102142. https://doi.org/10.1016/j.learninstruc.2025.102142 (60 studies; high assistance helps low prior knowledge, d = 0.505; low assistance helps high prior knowledge, d = −0.428; high heterogeneity)
- Kalyuga (2007). Expertise reversal effect and its implications for learner-tailored instruction. *Educational Psychology Review*, 19, 509–539. https://doi.org/10.1007/s10648-007-9054-3 (review; pages **unverified**)
- Adesope, Trevisan & Sundararajan (2017). Rethinking the use of tests: a meta-analysis of practice testing. *Review of Educational Research*, 87(3), 659–701. https://doi.org/10.3102/0034654316689306 (g = 0.51 against restudy; by format: MCQ 0.70, free recall 0.62, cued recall 0.58, short answer 0.48; feedback 0.63 vs no feedback 0.60, not significantly different)
- Bisra, Liu, Nesbit, Salimi & Winne (2018). Inducing self-explanation: a meta-analysis. *Educational Psychology Review*, 30, 703–725. https://doi.org/10.1007/s10648-018-9434-x (g = 0.55 over 64 studies; page numbers **unverified**)
- Cromley, Du & Dane (2020). Drawing-to-learn: does meta-analysis show differences between technology-based drawing and paper-and-pencil drawing? *Journal of Science Education and Technology*, 29(2), 216–229. https://experts.illinois.edu/en/publications/drawing-to-learn-does-meta-analysis-show-differences-between-tech/ (g = 0.69 overall; factual 0.85, inferential 0.44, transfer 0.22; volume **unverified**, the source page lists two different volumes)
- Mayer (2023). Research-based principles for designing multimedia instruction. In Overson et al. (Eds.), *In their own words*, 143–157. APA Division 2. https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf (multimedia principle: 13 comparisons, median d = 1.35)
- Noetel, Griffith, Delaney, Sanders, Parker, del Pozo Cruz & Lonsdale (2021). Video improves learning in higher education: a systematic review. *Review of Educational Research*, 91(2), 204–236. https://doi.org/10.3102/0034654321990713 (105 studies; replacing other teaching g = 0.28, adding video g = 0.80; volume and pages **unverified**)
- Barbieri, Miller-Cotto, Clerjuste & Chawla (2023). A meta-analysis of the worked examples effect on mathematics performance. *Educational Psychology Review*, 35, 11. https://doi.org/10.1007/s10648-023-09745-1 (g = 0.48; 55 studies; self-explanation prompts lowered the effect)
- Atkinson, Renkl & Merrill (2003). Transitioning from studying examples to solving problems: effects of self-explanation prompts and fading worked-out steps. *Journal of Educational Psychology*, 95(4), 774–783. https://doi.org/10.1037/0022-0663.95.4.774 (experiment 1, near and far transfer, [secondary access](../research/403-fading-schedule.md#direction-and-prompts)). Earlier results in [Renkl, Atkinson & Maier (2000)](https://escholarship.org/uc/item/81b9j9hs).
- Koedinger, Carvalho, Liu & McLaughlin (2023). An astonishing regularity in student learning rate. *PNAS*, 120(13), e2221311120. https://doi.org/10.1073/pnas.2221311120 (the δ anchor, see [B9](../parameters.md#b9))
- The conversion rule from effect sizes to multipliers, the text-lesson anchor, the faded-example step, the feedback fraction c, and mapping prior-knowledge groups onto P: team judgement, no source.
