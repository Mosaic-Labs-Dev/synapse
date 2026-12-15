# ADR-0066: Starting learning gain for each question and teaching format, from research, fitted per student

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B20](../parameters.md#b20) (changed), new rows [B22](../parameters.md#b22), [B23](../parameters.md#b23), [C61](../parameters.md#c61)

## Context

The score needs to know how much a question or lesson raises ability ([ADR-0051](0051-score-by-change-in-exam-day-marks.md), [ADR-0065](0065-teaching-and-switching-cost-time.md)). So far there was one learning step δ for any question ([B9](../parameters.md#b9)) and one guessed lesson gain for any lesson ([B20](../parameters.md#b20)). A quick check in ADR-0065 showed that how often untaught items get picked depends strongly on the lesson gain. The formats chosen for the first version are:

- **Questions:** worded (short answer, numbers or expressions), multiple choice, open-ended, drawing on paper with a self-check, and memorisation cards.
- **Teaching:** text, text with a code-rendered image, Manim video, worked example, and faded worked example.

Research reports effects as differences between groups of students on a later test (Hedges' g or Cohen's d). The score needs a gain in ability per use, in logits. No study measures that directly, so turning one into the other is a judgement call. This ADR makes the judgement explicit and lets each student's own answers correct it.

## Decision

- **Each format gets a multiplier** on a reference gain:
  - questions: gain = δ ([B9](../parameters.md#b9)) × the format's multiplier ([B22](../parameters.md#b22));
  - lessons on an untaught item: gain = text-lesson gain ([B20](../parameters.md#b20)) × the format's multiplier ([B23](../parameters.md#b23)).
- **Each multiplier starts from the research below, with an uncertainty, and is fitted per student.** Each is a log-normal prior, updated from how this student's answers change after each format is used. With little data it stays near the prior.
- **Conversion rule ([C61](../parameters.md#c61), a judgement call):** multiplier = exp(g ÷ 2) for an effect measured within the same studies. Differences between formats that come from *different* studies are halved again, because they are confounded by everything else that differed. A median from a single research group's lab studies is quartered. The halving reflects that effects on a final test pool many uses and are inflated by lab conditions and publication bias. The exact factors are **not evidence**.
- **The anchor values stay guesses.** δ = 0.1 logits ([B9](../parameters.md#b9), from Koedinger et al. 2023). The text-lesson gain is 3δ = 0.3 logits ([B20](../parameters.md#b20)): no study measures the gain from a first lesson on a new item in this form.

### Questions (multiplier on δ)

| Format | Prior multiplier | Uncertainty (log-sd) | Evidence |
|---|---|---|---|
| Worded (short answer, numbers, expressions) | 1.0 (reference) | — | Practice tests beat restudy, g = 0.51; short-answer tests g = 0.48 (Adesope et al. 2017) |
| Multiple choice | 1.0 | 0.3 | MCQ g = 0.70 in the same meta-analysis, but from different studies than short answer, so no reliable difference |
| Memorisation card (cued recall) | 1.0 | 0.2 | Cued recall g = 0.58 (Adesope et al. 2017) |
| Open-ended (explain or recall freely) | 1.1 | 0.3 | Free recall g = 0.62 (Adesope et al. 2017), (0.62 − 0.48) ÷ 2 ÷ 2 ≈ 0.04 → about 1.04; prompted self-explanation g = 0.55 against other study methods (Bisra et al. 2018) nudges it up to 1.1 (judgement) |
| Drawing on paper, then self-check | 1.0 | 0.5 | Learner-made drawings g = 0.69 overall, but 0.22 on transfer (Cromley et al. 2020); our version is self-marked retrieval with no direct evidence, so a wide prior |

**Plainly:** research does not separate the question formats reliably. They all start near one practice question's worth, and the student's own data decides.

### Lessons on an untaught item (multiplier on the text-lesson gain)

| Format | Prior multiplier | Uncertainty (log-sd) | Evidence |
|---|---|---|---|
| Text | 1.0 (reference) | — | Anchor is a guess ([B20](../parameters.md#b20)) |
| Text with a code-rendered image | 1.4 | 0.4 | Words with pictures beat words alone, median d = 1.35 over 13 comparisons (Mayer 2023). These are lab studies from one research group, so quartered: exp(1.35 ÷ 4) ≈ 1.4 |
| Manim video | 1.6 | 0.5 | Video replacing other teaching g = 0.28 (Noetel et al. 2021), on top of the image multiplier: 1.4 × exp(0.28 ÷ 2) ≈ 1.6 |
| Worked example | 1.3 | 0.3 | Worked examples g = 0.48 in maths (Barbieri et al. 2023): exp(0.48 ÷ 2) ≈ 1.3. The comparisons were mostly other practice, not text lessons, so the step to "against text" is a judgement |
| Faded worked example | 1.4 | 0.4 | Fading steps beat example-then-problem pairs on near transfer but not reliably on far transfer (Atkinson et al. 2003). No pooled effect size, so worked example × 1.1 (judgement) |

- **Time is counted separately.** A video may teach more per use but take longer and cost more to make ([ADR-0058](0058-expected-time-per-question.md), [ADR-0065](0065-teaching-and-switching-cost-time.md)). The score picks by marks per minute, so a higher multiplier does not mean a format is always chosen.
- **Focus still applies.** Low focus lowers every gain the same way ([ADR-0060](0060-detect-fatigue-from-own-baseline.md)).

## Alternatives considered

- **One gain for every format:** ignores evidence that pictures, video and worked examples teach more than text alone.
- **Use the effect sizes directly as logit gains:** effects on a final test pool many uses, so taking them as the gain from one use would overstate it many times over.
- **Fixed multipliers, not fitted:** the evidence is mostly from other subjects and lab settings. Each student's data should be able to override it.

## Consequences

- The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) should rerun the ADR-0065 check with these priors, and test a student model whose true multipliers differ from the priors, to see that fitting recovers them.
- Fitting needs, for each use: the format, the item, and the student's next answers on that item. These are already logged for the student model.
- In one meta-analysis, adding self-explanation prompts to worked examples lowered the effect (Barbieri et al. 2023). So worked examples start without such prompts.

## Sources

- Adesope, Trevisan & Sundararajan (2017). Rethinking the use of tests: a meta-analysis of practice testing. *Review of Educational Research*, 87(3), 659–701. https://doi.org/10.3102/0034654316689306 (g = 0.51 against restudy; by format: MCQ 0.70, free recall 0.62, cued recall 0.58, short answer 0.48; feedback 0.63 vs no feedback 0.60, not significantly different)
- Bisra, Liu, Nesbit, Salimi & Winne (2018). Inducing self-explanation: a meta-analysis. *Educational Psychology Review*, 30, 703–725. https://doi.org/10.1007/s10648-018-9434-x (g = 0.55 over 64 studies; page numbers **unverified**)
- Cromley, Du & Dane (2020). Drawing-to-learn: does meta-analysis show differences between technology-based drawing and paper-and-pencil drawing? *Journal of Science Education and Technology*, 29(2), 216–229. https://experts.illinois.edu/en/publications/drawing-to-learn-does-meta-analysis-show-differences-between-tech/ (g = 0.69 overall; factual 0.85, inferential 0.44, transfer 0.22; volume **unverified**, the source page lists two different volumes)
- Mayer (2023). Research-based principles for designing multimedia instruction. In Overson et al. (Eds.), *In their own words*, 143–157. APA Division 2. https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf (multimedia principle: 13 comparisons, median d = 1.35)
- Noetel, Griffith, Delaney, Sanders, Parker, del Pozo Cruz & Lonsdale (2021). Video improves learning in higher education: a systematic review. *Review of Educational Research*, 91(2), 204–236. https://doi.org/10.3102/0034654321990713 (105 studies; replacing other teaching g = 0.28, adding video g = 0.80; volume and pages **unverified**)
- Barbieri, Miller-Cotto, Clerjuste & Chawla (2023). A meta-analysis of the worked examples effect on mathematics performance. *Educational Psychology Review*, 35, 11. https://doi.org/10.1007/s10648-023-09745-1 (g = 0.48; 55 studies; self-explanation prompts lowered the effect)
- Atkinson, Renkl & Merrill (2003). Transitioning from studying examples to solving problems: effects of self-explanation prompts and fading worked-out steps. *Journal of Educational Psychology*, 95(4), 774–783. https://asu.elsevierpure.com/en/publications/transitioning-from-studying-examples-to-solving-problems-effects- (fading helps near transfer)
- Koedinger, Carvalho, Liu & McLaughlin (2023). An astonishing regularity in student learning rate. *PNAS*, 120(13), e2221311120. https://doi.org/10.1073/pnas.2221311120 (the δ anchor, see [B9](../parameters.md#b9))
- The conversion rule from effect sizes to multipliers, the text-lesson anchor and the faded-example step: team judgement, no source.
