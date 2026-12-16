# Research note: lesson gain for a never-taught item (B20)

- **Issue:** #68
- **Parameter:** [B20](../parameters.md#b20) (and through it [B23](../parameters.md#b23), [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md))
- **Date:** 2026-12-16
- **Status:** Proposed. This note gives evidence and options; it does not decide the value.
- **Depth:** deep. B20 changes which items are taught and when ([ADR-0065](../decisions/0065-teaching-and-switching-cost-time.md)), and it was the value that moved simulator run 001 the most ([simulator run 001](../evidence/simulator-run-001.md)).

## The question

B20 is the ability gain, in logits, from one text lesson on an item the student has never been taught. The issue asks:

1. After a first lesson, what is a typical first-attempt accuracy on a new skill?
2. Converted to logits on our IRT scale, given a typical accuracy before the lesson, what gain is that?
3. How much do students vary?

## What B20 does in the code

The selector adds B20 to the item's ability ([`packages/core/src/selector/score.ts`](../../packages/core/src/selector/score.ts), `lessonGain`):

> gain = B20 × m_f ([B23](../parameters.md#b23)) × a(P) ([C63](../parameters.md#c63)) × focus

An untaught item starts at ability θ = 0 ([A9](../parameters.md#a9), accepted). The chance of a right answer is logistic(a × (θ − b)), with discrimination a = 1 ([C13](../parameters.md#c13), itself a guess). So for an item of average difficulty (b = 0) the selector already believes, before any lesson, that the student has a 50% chance. On that scale B20 is **the move from the selector's starting belief to the level after the lesson**, not the move from a real pretest.

That reading is an **assumption**, not a consequence of the maths: it ties B20 to A9's 50% start for items never taught. On new material the real accuracy before a lesson can be lower: the pretests in sources 4 and 5 were 36 to 48% (source 4's chance level is unknown, see its entry), and a separate survey for source 7 reports a 0% base rate on its material (not re-verified). With a 50% start, a lesson that brings an item to the post-instruction level adds only about 65% − 50% to the selector's marks, so lessons can stay underrated whatever B20 is. Whether A9 should apply to never-taught items is open in #227.

B20 is used in three places:

1. The selector's score, through the formula above.
2. The simulator's model of the selector's belief update (`learnFromAnswer` in [`packages/sim/src/simulate.ts`](../../packages/sim/src/simulate.ts)).
3. A baseline policy in [`packages/sim/src/policies.ts`](../../packages/sim/src/policies.ts).

In both the belief update and the candidate's chance of a right answer (`chanceRight` in `score.ts`), the first answer after a lesson is judged against the ability from *before* the lesson, and the gain is added afterwards. Fitting B20 from first attempts after lessons assumes the opposite order. This is ticketed as #228.

Forgetting is handled separately by FSRS (exam-day recall, [ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)). So B20 is an immediate gain, and immediate post-tests are the right kind of evidence for it.

## Sources

All read on 2026-12-16.

### 1. Koedinger, Carvalho, Liu & McLaughlin (2023)

- **Citation:** Koedinger, K. R., Carvalho, P. F., Liu, R., & McLaughlin, E. A. (2023). An astonishing regularity in student learning rate. *PNAS*, 120(13), e2221311120. [doi:10.1073/pnas.2221311120](https://doi.org/10.1073/pnas.2221311120) (open copy: [PMC10068755](https://pmc.ncbi.nlm.nih.gov/articles/PMC10068755/)).
- **Type and quality:** peer-reviewed, high-impact journal. Mixed-effects logistic regression (iAFM) on first attempts. 27 DataShop datasets, 6,946 learners, more than 1.3 million observations, 12 courses: 16 math, 5 science and 6 language datasets, from late elementary school to college. The data are classroom and homework logs from tutors, online courses and games, not lab studies. The authors are the builders of the tutors and of DataShop; no financial conflict is stated.
- **What it found:**
  - Students start at about 65% correct after "noninteractive verbal instruction (i.e., text or lecture)". This is the median population intercept across datasets, 65.42%; the mean is 61.79% (95% CI 56.77–66.82%).
  - For the middle half of students (interquartile range, median across datasets) the starting level runs from about 55% (25th percentile, 55.21%) to 75% (75th percentile, 75.17%). The median SD of student intercepts is 0.651 logits.
  - Learning per practice opportunity is a median 0.09 logits; that is [B9](../parameters.md#b9) and issue #69, not this note.
- **Limitations:**
  - The 65% is a model intercept, not a measured pretest or post-test.
  - **No accuracy before instruction is reported**, so the paper fixes the level after a lesson, not the size of the jump.
  - An observation is "often a step in a problem solution", so the figure is step-level.
  - Two datasets with initial success above 80% were excluded.
  - The authors say the data come from favourable deliberate-practice settings.
- **Fit for Synapse and rating:**
  - **Strong** for the level after instruction on tutor steps: a large, multi-subject classroom sample, and the replications below agree.
  - **Weak** for whole multi-step exam questions, which the data do not cover (see source 6).

### 2. Simpson, Norberg & Fancsali (2024): MATHia replication

- **Citation:** Simpson, Norberg & Fancsali (2024). Replicating an "Astonishing Regularity in Student Learning Rate". *Proceedings of the 17th International Conference on Educational Data Mining (EDM 2024)*, short paper, pp. 420–425. [EDM proceedings](https://educationaldatamining.org/EDM2024/proceedings/2024.EDM-short-papers.40/index.html); also [ERIC ED675636](https://files.eric.ed.gov/fulltext/ED675636.pdf).
- **Type and quality:** peer-reviewed conference short paper. The same model on six MATHia geometry/area workspaces (about 3,000 students each, 570 for one; 821,890 observations), from US K-12 "business as usual" use in 2022–23. The authors work at Carnegie Learning, which makes MATHia; that is a possible conflict of interest.
- **What it found:**
  - Shrunken student intercept variances run from 0.321 to 0.810, which is SDs of about 0.57 to 0.90 logits.
  - Fixed intercepts run from −0.31 to 1.69 logits, with wide confidence intervals.
  - Learning rates run from 0.16 to 0.48 logits per opportunity. 0.48 is the highest of the six workspaces, not a typical value.
- **Limitations:**
  - The authors write that "all is not well with the iAFM applied to the MATHia data" and that the intercepts were poorly estimated.
  - It covers one maths topic area.
- **Fit for Synapse and rating:** **moderate** for the student spread. It agrees with source 1 on the size of the spread. It is weak for the level, because its intercepts are so uncertain.

### 3. Lee et al. (2026): re-analysis of the regularity

- **Citation:** Lee, H., Lichand, G., Barnard, C., Klotz, L., Thille, C., Kim, Y., & Domingue, B. W. (2026). Revisiting the Regularity of Student Learning Rate: Sensitivity to Which Observations Are Included. arXiv [2605.01690](https://arxiv.org/abs/2605.01690), **v2**. v1 had a different title and different numbers.
- **Type and quality:** preprint, listed as accepted at ACM Learning at Scale 2026; the proceedings version was not checked. It refits the same model on 26 of the 27 datasets, either truncating each student's practice on a skill or splitting short and long practice sequences.
- **What it found:**
  - The spread of student *learning rates* rises a lot depending on which attempts are included.
  - The spread of student *intercepts* is stable: a median change of −1.5% with truncation, and about 0% with the split.
- **Limitations:** a preprint; it does not test the reasons it suggests.
- **Fit for Synapse and rating:** **moderate** support that the 0.65-logit spread between students in the post-instruction level does not depend on how the data were cut.

### 4. Kulgemeyer & Wittwer (2022): one explainer video, pre- and post-test

- **Citation:** Kulgemeyer, C., & Wittwer, J. (2022). Misconceptions in physics explainer videos and the illusion of understanding: an experimental study. *International Journal of Science and Mathematics Education*. [doi:10.1007/s10763-022-10265-7](https://doi.org/10.1007/s10763-022-10265-7) ([PMC8932681](https://pmc.ncbi.nlm.nih.gov/articles/PMC8932681/)).
- **Type and quality:** peer-reviewed, randomised online experiment. N = 149 first-semester pre-service elementary teachers at one German university, most with no physics in their last three school years.
- **What it found:** in the correct-video condition (n = 80, a 2:23-minute video), conceptual knowledge on a 0–1 scale rose from 0.45 (SD 0.19) on the pretest to 0.63 (SD 0.18) on the post-test (Table 3). With a video containing misconceptions (n = 69, 2:12 minutes), it went from 0.48 to 0.50, yet students in both groups felt they understood equally well.
- **Limitations:**
  - The score is not first-attempt accuracy. Each of the nine multiple-choice items has four options, "two of the options being the scientifically correct solution" and two "a solution one would pick when holding a misconception". The scoring rule is stated: the conceptual scale sums "all scientifically correct answers", and a separate misconceptual scale sums "all answers indicating a misconception". Table 3 gives both on a 0–1 range, but the paper does not say how the sums are normalised.
  - The chance level is not resolved. The paper does not say how many options a student could select per item, and it reports no chance level or guessing correction. The expected score from random answering depends on that number: if students picked exactly two options at random, it would be about 0.5 and the pretest of 0.45 would be near chance; with a different number of selections it would differ. This is **unverified**.
  - Taking logits of this score gives −0.20 to 0.53, +0.73. That figure is shown for comparison only and is **unverified** as a gain in first-attempt accuracy.
  - The same test was used before and after.
  - The post-test followed the video, but the paper does not state the interval.
  - Conceptual physics, not exam problems.
  - The lesson was a video, not text.
- **Fit for Synapse and rating:** **weak**. It is one of few measured "one short lesson, same skill, before and after" results found, but the pretest score's chance level is unknown (it would be near chance only if students picked exactly two options) and the setting is different.

### 5. DeCaro & Rittle-Johnson (2012): one tutoring session, pre- and post-test

- **Citation:** DeCaro, M. S., & Rittle-Johnson, B. (2012). Exploring mathematics problems prepares children to learn from instruction. *Journal of Experimental Child Psychology*, 113, 552–568. [doi:10.1016/j.jecp.2012.06.009](https://doi.org/10.1016/j.jecp.2012.06.009).
- **Type and quality:** peer-reviewed experiment. N = 159 children in grades 2 to 4 learning mathematical equivalence. Only children who scored below 80% on a classroom pretest took part. At least a day later, each child had a one-to-one session of about 45 minutes: a problem-solving block and an instruction block, in either order, then an immediate post-test.
- **What it found:**
  - Pretest: "M = 47 % correct, SD = 27%" on procedural items and "M = 36 % correct, SD = 19%" on conceptual items.
  - Immediate post-test, pooled over conditions: procedural "M = 72 %, SE = 2 %" and conceptual "M = 62 %, SE = 2 %".
  - In logits: procedural −0.12 to 0.94, about +1.06; conceptual −0.58 to 0.49, about +1.06.
- **Limitations:**
  - The quoted post-test means come from ANCOVAs with pretest scores and age as covariates. The raw post-test cell means in Table 2 (procedural 74, 73, 70 and 69%; conceptual 59, 60, 64 and 64%) average 71.5% and 61.8%, so the adjustment barely changes the pooled figures.
  - The participants were children.
  - The session included practice, not instruction alone.
  - Children at 80% or above on the pretest were excluded.
- **Fit for Synapse and rating:** **weak**. The session is not one lesson, and the population is far from exam students.

### 6. Heffernan & Koedinger (1997): steps versus whole problems

- **Citation:** Heffernan, N. T., & Koedinger, K. R. (1997). The composition effect in symbolizing: the role of symbol production vs. text comprehension. [Author copy](https://www.cs.cmu.edu/~neil/my_papers/RevisedCogPsy976.0.html). The venue is believed to be the *Proceedings of the Cognitive Science Society* 1997, **not verified**.
- **Type and quality:** a conference paper on a classroom test with 79 ninth graders.
- **What it found:**
  - Problems that composed two steps were answered correctly about 22 percentage points less often than the same two steps asked separately.
  - The paper cites Singley, Anderson & Gevins (1991) for the observation that some students solve both parts and still fail the composed version. This test does not measure that itself.
- **Limitations:** one old classroom test on algebra symbolization, with the venue unconfirmed; the gap is for two-step composition only.
- **Fit for Synapse and rating:** **weak** but direct on the point. A whole exam question is likely to be answered right less often than one tutor step, so 65% is likely an upper estimate for our questions. The size of the drop for our questions is **unverified**.

### 7. Rohrer & Taylor (2007): high accuracy right after instruction that does not last

- **Citation:** Rohrer, D., & Taylor, K. (2007). The shuffling of mathematics problems improves learning. *Instructional Science*, 35, 481–498. [doi:10.1007/s11251-007-9015-8](https://doi.org/10.1007/s11251-007-9015-8).
- **Type and quality:** peer-reviewed lab experiments with undergraduates; small samples (Experiment 2: n = 18).
- **What it found:**
  - **Experiment 1 (permutations):** after one tutorial and two worked examples, accuracy on the first practice problems was 95%. The PR red-team review reports that this excludes students who got both first practice problems wrong (6 of 66); that exclusion is **not re-verified** here.
  - **Experiment 2 (volumes of four solids, one formula each, n = 18):** per the PR red-team review (pp. 490–492), session 1 had four tutorials and then 16 practice problems. Average accuracy across those problems was 87% when they were blocked and 43% (−0.28 logits) when they were mixed. This is an average over a practice session, not a first attempt, and not a gain paired with a pretest. Mixed is closer to an exam, where the student must first recognise which formula a problem needs.
  - The 0% base rate comes from a separate survey of 25 other students before any teaching, so it is not a pretest of the Experiment 2 sample (per the same review).
  - In Experiment 2, blocked practice gave 89% during practice but 20% a week later, against 63% for mixed practice. Most errors at the test were picking the wrong formula.
  - The experiment designs, the 16 problems and the 25-student survey are taken from the red-team reviews; the full text could not be fetched again for this note, so they are **not re-verified**.
- **Limitations:** small lab samples of undergraduates on narrow procedures (Experiment 1: permutations; Experiment 2: four volume formulas); accuracy is averaged over practice, not a separate test.
- **Fit for Synapse and rating:** **moderate** as evidence *against* reading much into accuracy right after a lesson. Accuracy straight after instruction on one narrow procedure can be far higher than accuracy on a mixed exam, where the student must first recognise which skill is needed. Synapse models forgetting separately, but not this "which skill?" cost.

### 8. Worked-example effect sizes (checked, not usable for B20)

- **Citation:** Barbieri, C. A., Miller-Cotto, D., Clerjuste, S. N., & Chawla, K. (2023). A meta-analysis of the worked examples effect on mathematics performance. *Educational Psychology Review*, 35, 11. [doi:10.1007/s10648-023-09745-1](https://doi.org/10.1007/s10648-023-09745-1).
- **Type and quality:** peer-reviewed meta-analysis of experiments in mathematics, using robust variance estimation. Only the abstract was read; the full text, study count and samples are **not verified**.
- **What it found:** g = 0.48 for worked examples against problem-solving controls.
- **Fit for Synapse and rating:** **none** for B20; it informs B23.
- **Why it doesn't set B20:** it is a difference between two forms of instruction, not a gain against no instruction. It already informs the worked-example multiplier in [B23](../parameters.md#b23). The search found no meta-analysis of instruction against no instruction, or of gains within one session.

### Also seen, not relied on

- Sweller's and Renkl's worked-example studies, listed in the issue, were **not read as sources** for this note. That body of work compares worked examples with problem solving, so like source 8 it would give differences between formats, not a gain against no instruction. Barbieri et al. (2023) is used as its summary.

- Skycak (2023), [blog critique](https://www.justinmath.com/critique-of-paper-an-astonishing-regularity-in-student-learning-rate/) of source 1. Not peer-reviewed. It argues that part of the spread in initial knowledge may be differences in learning from the instruction itself. Rating: **weak**.
- [munimtechnologies/learning-rate-regularity](https://github.com/munimtechnologies/learning-rate-regularity). Self-published, says it was made with AI agents, no final results. Rating: **none**.
- McLaren et al. (2016) ([doi:10.1016/j.chb.2015.08.038](https://doi.org/10.1016/j.chb.2015.08.038)) and Crouch et al. (2004) ([doi:10.1119/1.1707018](https://doi.org/10.1119/1.1707018)). Only the abstracts could be read, so no numbers are used. Rating: **none** for B20.

## Measuring instead of reading

There is no Synapse student data yet. Public DataShop datasets with pretests could give a measured jump, but most need an account and data agreements, so that was not attempted in this note. The fit that matters is the per-student one in the B20 row, but first attempts after lessons do not give the value directly. They measure the level after the lesson. A gain is that level minus the level before, and for a never-taught item the level before is not observed: the selector assumes 50% (A9, #227). So a gain fitted from first attempts alone is a measured level minus an assumed baseline. A measured gain needs attempts both before and after a lesson on the same item, such as a short check before teaching; the order in which the code applies the gain is in #228.

## Converting to B20

Logits are logit(p) = ln(p ÷ (1 − p)). With a = 1 (C13) and a(P = 0.5) = exp(0.25 − 0.47 × 0.5) ≈ 1.015 (C63):

| Reading | Post-lesson level | Logits | B20 = logits ÷ a(0.5) |
|---|---|---|---|
| Median dataset (source 1) | 65.42% | 0.638 | **≈ 0.63** |
| Mean across datasets (source 1) | 61.79% | 0.481 | ≈ 0.47 |
| 25th percentile student | 55.21% | 0.209 | ≈ 0.21 |
| 75th percentile student | 75.17% | 1.108 | ≈ 1.09 |
| Task-specific score change, 2.5-minute video (source 4; 0–1 score, chance level unknown, **unverified** as accuracy or logits) | 0.45 → 0.63 | (+0.73 if read as accuracy) | not used |
| Task-specific score change, 45-minute session including practice (source 5; not one lesson) | 47% → 72%, 36% → 62% | +1.06 | not used |

**How to read the table.** In the first four rows the selector is assumed to start an average item at 50% (A9) and is asked to end at the measured post-instruction level. That is the reading consistent with the selector's own scale. The last two rows are task-specific pre/post score changes, shown for context only and not used for B20: source 4's scale has an unknown baseline, so its change is not a logit gain, and source 5's session included practice, so it does not estimate one lesson. They are not a one-lesson range. In both, the pretests were around 36 to 50%. On material that is genuinely new, a real pretest would likely be lower; the real jump would be larger only if the level after the lesson stayed the same, which these sources do not show (sources 4 and 5 include practice or differ in prior knowledge, and none fixes the endpoint across starting levels). As long as the selector starts never-taught items at 50% (A9), that larger jump is not the right B20. If that start changes (#227), B20 has to be re-derived from the new start.

**What the evidence supports:** on the selector's scale, the current 0.3 is below every reading of the evidence except the 25th percentile student. A text lesson on an average untaught item would then predict about 58% afterwards, against a median post-instruction level of about 65%. That comparison holds only under the 50% start (A9); it is not a measured gain. It is consistent with run 002's finding that the selector underrates lessons, which is a result for one simulated world ([simulator run 002](../evidence/simulator-run-002.md)).

### A problem with the form, not the number

- **The evidence points to a level after instruction, not a jump.** The 65% is the median across datasets of first-practice accuracy at knowledge-component level, after course instruction and with prerequisites in place (source 1). It is a scenario anchor: it does not establish one floor shared by every student and item, nor the level after one short tutor lesson. A fixed jump lands at a different level for every item difficulty: the selector predicts logistic(B20 − b) after the lesson. With B20 = 0.63 and a(P) applied as in `score.ts`, a hard item (b = 1) would predict about 43% after a lesson, and an easy item (b = −1) about 83%. In source 1, post-instruction accuracy is about 65% at the median dataset, with variation across items absorbed by the model's knowledge-component intercepts. Whether harder items have lower post-lesson accuracy in the same way is **unverified**.
- **The sweep the issue proposes only works as a target floor.** The issue comment asks for lower post-lesson levels, such as 45% and 55%, to be swept for multi-step exam questions (source 6). As a jump from the selector's 50% start, a 45% level would be a *negative* gain. The simulator's evidence world treats the level as a floor instead: the gain is max(0, target − θ) (`lessonTargetLogit` in [`packages/sim/src/students.ts`](../../packages/sim/src/students.ts), applied in [`packages/sim/src/simulate.ts`](../../packages/sim/src/simulate.ts)). So a 45% target raises only students below 45% on that item and leaves a student at 50% unchanged. Those sweeps test how many students sit below the target, not the size of a jump.
- **With a level, expertise reversal falls out.** A student already above the level gains nothing from the lesson. Part of what [C63](../parameters.md#c63) models with a(P) would then come from the form itself, and C63 and B20 might double count. That is for #71 to check.

## Options for the maintainers

These are options, not a decision.

1. **Keep the jump form and change the number.**
   - Set B20 from the median post-instruction level on the selector's own scale, about 0.63 logits.
   - Keep the per-student fit already in the row, with a prior wide enough to cover the middle half of students (about 0.2 to 1.1).
   - This changes only `tunables.yaml` and the row. It leaves the dependence on item difficulty described above.
2. **Change B20 to a post-lesson level, as in the simulator's evidence world.** This is an **unverified** design option: one shared floor taken from an aggregate across datasets and course instruction, not a measured property of one tutor lesson.
   - After a text lesson the predicted log-odds become max(current, L), so L is a target floor: a student already above it gains nothing. L is a prior of about 0.64 logits (the median dataset) and a student SD of about 0.65 logits (sources 1 to 3). The simulator's evidence world uses the rounded 0.62 and 0.7 (`packages/sim/src/students.ts`); either set is within the evidence. L is a level, but first attempts after lessons fit it only where the floor binds, that is, where the student started below L. A student who started above it stays where they were under any lower floor (one at 65% stays at 65% under a 45% or a 55% floor), so those attempts say nothing about L. Fitting L therefore needs either cases known to start below the floor or a model of starting ability, with the uncertainty about which cases moved carried into the fit; for never-taught items the starting ability is itself the assumption in #227. The format multipliers (B23) apply to the gap. For an average never-taught item under A9's 50% start, a target below 50% (such as the 45% sweep) predicts no change at all; whether the selector should start lower there is #227.
   - This changes the form decided in [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md), so it needs a new ADR that supersedes that part, plus a code change in the selector. It also lets the lower multi-step levels be swept directly.
3. **Leave B20 as is and only learn it per student.** On the selector's scale, the current prior of 0.3 is below every evidence-based reading except the 25th percentile student. Under the 50% start (A9) that suggests early picks may underrate lessons; whether they do for real students is not measured, and the per-student fit has the baseline problem described under "Measuring instead of reading".

Whatever is chosen, the simulator should be re-run with the selector's lesson value set from this evidence ([simulator run 002](../evidence/simulator-run-002.md), point 2).

### Ranges the simulator should sweep

Keep these two lists separate. They are different quantities.

- **Selector side (B20, a jump in logits):** 0.3 (current), 0.63 (median), 1.1 (75th percentile student).
- **True-world side (post-lesson level, `lessonTargetLogit`):** 65% (step-level median), 55% and 45% (multi-step exam questions, whose level is **unverified**; source 6 shows the direction but not the size for our questions, and source 7's 43% after mixed practice is one data point; research in #229).

## Unverified

- The post-lesson level for whole multi-step exam questions (#229).
- In Rohrer & Taylor (2007): the exclusion behind the 95% (6 of 66), the Experiment 2 design (four tutorials, 16 practice problems) and the 25-student base-rate survey. All are reported by the PR red-team reviews and were not re-checked.
- In Kulgemeyer & Wittwer (2022): how many options students could select, and so the chance level, and how the summed scores were normalised to 0–1.
- Whether the level depends on item difficulty once instruction is given.
- The full text of Barbieri et al. (2023), the venue of Heffernan & Koedinger (1997), and the numbers of McLaren et al. (2016) and Crouch et al. (2004).
- Whether the post-instruction level after text alone matches the level after a lecture. Source 1 pools "text or lecture".

## Spot check of sources 4 and 5

These two sources carry the measured jumps, so their numbers were checked against the papers themselves on 2026-12-16:

- **Kulgemeyer & Wittwer:** Table 3 and the method section ("Conceptual and Misconceptual Knowledge") on the PMC page.
- **DeCaro & Rittle-Johnson:** the author manuscript ([Vanderbilt copy](https://cdn.vanderbilt.edu/vu-sub/wp-content/uploads/sites/280/2023/08/02211010/ATME3_DeCaroRittle-Johnson_JECP2012.pdf)).

The quotes above come from those sources.
