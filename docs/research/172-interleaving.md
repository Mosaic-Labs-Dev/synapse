# When should the selector mix related problems?

**Recommendation for [#172](https://github.com/Mosaic-Labs-Dev/vanilla/issues/172).** Keep mixed practice available when an exam asks students to choose among methods they have encountered. Test how often the current rule produces those choices before changing the score. Evidence for better delayed scores on some school maths problems is **moderate**. There is **no evidence here** for a fixed schedule, an extra gain per switch or a cutoff for starting mixed practice in Vanilla.

Consider two questions that give a circle's radius. One asks for the length of a fence around it, the other for the amount of turf needed to cover it. If the worksheet says “area” at the top, it gives away the method. Mixing the questions without that cue gives the student practice deciding between circumference and area. That is **discrimination**. **Spacing** changes how long it has been since the last area problem. An unrelated question could fill that interval without presenting a competing method. **Switch cost** is extra time spent reorienting. A delayed score difference alone cannot separate these effects.

For an unfamiliar procedure, keep the existing lesson and worked-example options. Once both methods have been taught, check whether the student chooses correctly on fresh, unlabelled problems. This is a proposed use of [ADR-0004](../decisions/0004-evidence-based-methods.md). Prior teaching is a practical way to make a choice possible, with no verified mastery threshold. Avoid forcing alternation on every question or across unrelated topics.

## What the evidence supports

The records, full texts and code cited below were checked on 2026-12-16 unless marked **unverified**. This is a targeted check of delayed maths outcomes, plausible mechanisms and counterexamples. The ratings concern applicability to the selector. The classroom records are older and share authors. The more recent lab studies test different tasks.

### Delayed maths tests

The classroom results come from the US Department of Education's What Works Clearinghouse (WWC). Use the [public study and findings export, 2025-02-10](https://github.com/betsyjwolf/what-works-clearinghouse-data_2_10_25/blob/8b4bec065463ef5fd93c0ff19c7148f933090465/WWC-export-archive-2025-Feb-10-160829/Interventions_Studies_And_Findings.csv) and [data dictionary](https://github.com/betsyjwolf/what-works-clearinghouse-data_2_10_25/blob/8b4bec065463ef5fd93c0ff19c7148f933090465/WWC-export-archive-2025-Feb-10-160829/ReviewDictionary.csv). Filter by `f_FindingID` and compare `f_Intervention_Mean`, `f_Comparison_Mean`, `f_Period` and `f_Is_Statistically_Significant`. This is an independent review of peer-reviewed classroom trials. All three met WWC standards without reservations. The full classroom papers, exact ages, prior instruction and conflicts of interest remain **unverified**.

#### Mixed practice across schools · moderate

Rohrer, D., Dedrick, R. F., Hartwig, M. K., & Cheung, C.-N. (2020). [A randomized controlled trial of interleaved mathematics practice](https://doi.org/10.1037/edu0000367). *Journal of Educational Psychology, 112*(1), 40–52. [WWC study 88770](https://ies.ed.gov/ncee/wwc/Study/88770), main finding 28513.

This multisite cluster randomised trial had low attrition and nonresponse. The author-developed grade 7 test favoured mixed practice. WWC records 62.2% versus 37.6% for 787 students across 28 and 26 clusters, with the period coded as 43 days. The separate pilot is excluded.

An [unverified manuscript transcription](https://github.com/Learning-Design-Alliance/learning-wiki/blob/2b58d73b04a73471e054372fe1113d8c29658a28/observations/rohrer-2020.yaml) gives 60.7% for the first mean and counts 33 days from a shared review. The reason for the mean difference is **unverified**. Avoid treating the WWC period as days since last review.

#### A second delayed test · moderate overall, weak for individual methods

Rohrer, D., Dedrick, R. F., & Burgess, K. (2014). [The benefit of interleaved mathematics practice is not limited to superficially similar kinds of problems](https://ies.ed.gov/ncee/wwc/Study/80702). *Psychonomic Bulletin & Review, 21*(5), 1323–1330.

In this single-site randomised trial with 140 seventh graders, the full researcher-developed test at two weeks favoured interleaving (0.72 versus 0.38 correct, finding 5634). For proportion word problems the means favoured interleaving but WWC did not flag the difference as significant (0.78 versus 0.61, finding 5636). The four problem types share students. Counting them or a second review of the study as independent replications would exaggerate the evidence.

#### Graphing and slope · moderate

Rohrer, D., Dedrick, R. F., & Stershic, S. (2015). [Interleaved practice improves mathematics learning](https://doi.org/10.1037/edu0000001). *Journal of Educational Psychology, 107*(3), 900–908. [WWC study 89950](https://ies.ed.gov/ncee/wwc/Study/89950), findings 57010 and 57012.

The [archived abstract](https://github.com/vassiliphilippov/erct-papers/blob/13c69b34aa69fd9f07c922bdd90a038ae5dfdd43/_papers/22-rohrer-et-al-2014-interleaved-practice-math.md#L7-L25) describes the same practice problems reordered over three months for 126 seventh graders, with a review before testing. WWC records cluster randomisation. At 30 days the mean graphing scores were 84 versus 54 and slope scores 65 versus 29, favouring interleaving. WWC lists 63 students per outcome. Treat these as related outcomes from one trial. Matching problem counts still permits different gaps between repetitions.

#### Transfer to an actual exam · weak

These tests resemble delayed exam practice. They do not establish transfer to an independently set, timed exam, isolate a benefit from matching a particular pair or measure marks per study minute.

A contrary result worth checking directly is Samani, J., & Pan, S. C. (2021), [Interleaved practice enhances memory and problem-solving ability in undergraduate physics](https://doi.org/10.1038/s41539-021-00110-x), *npj Science of Learning, 6*(1). Unreviewed transcriptions describe two sections of an undergraduate physics course with 290 and 286 homework completers across successive stages, better [surprise tests](https://github.com/Learning-Design-Alliance/learning-wiki/blob/2b58d73b04a73471e054372fe1113d8c29658a28/claims/interleaving-criterial-test-benefit-physics.md) and [no significant midterm differences](https://github.com/Learning-Design-Alliance/learning-wiki/blob/2b58d73b04a73471e054372fe1113d8c29658a28/claims/interleaving-no-midterm-benefit-cramming.md). **Unverified** against the paper, including sample, analysis and conflicts. This lead receives no weight in the recommendation.

### What changes with the task?

The following checks use full peer-reviewed papers and their authors' public data. Counts reproduce descriptive means. Repeated responses from a student are dependent.

#### Transfer without adjacent contrasts · weak for exams

Zhou, Z., Singh, D., Tandoc, M. C., & Schapiro, A. C. (2023). [Building integrated representations through interleaved learning](https://doi.org/10.1037/xge0001415). *Journal of Experimental Psychology: General, 152*(9), 2666–2684. [Author copy](https://github.com/DhairyyaS/dhairyyas.github.io/blob/7ca62ea5ed8388a58a352087fd7da6216a38800e/files/pdfs/zhou-2023-interleaved.pdf), Experiment 2, pp. 2671–2673.

Within one online session, adults learned overlapping object pairs in both orders. Pairs sharing an object never appeared back to back. Of 84 recruits, 53 met the memory criteria (mean age 37.66).

In the [test data](https://github.com/schapirolab/itlblklearning/blob/ce7d716ab938c509871bbf1e7f9fd340557056c8/data/Exp2_data.csv), count `correct` over all trials, including missed trials in the denominator. Generalising a property to an indirectly linked object favoured intermixed over blocked pairs (181 versus 146 correct of 318 per condition, paired test p = .008). Accuracy for trained properties matched (297 each of 318). This suggests another route to gains besides directly contrasting adjacent problems. High exclusions, a forced choice and no delayed exam limit transfer. Authors declared no competing interests.

#### An immediate advantage for massing · moderate against universal mixing, weak for maths

Benitez, V. L., Zettersten, M., & Wojcik, E. (2020). [The temporal structure of naming events differentially affects children's and adults' cross-situational word learning](https://doi.org/10.1016/j.jecp.2020.104961). *Journal of Experimental Child Psychology, 200*, 104961. [Author copy](https://github.com/mzettersten/mzettersten.github.io/blob/55522803edab8a3f82d53076c853e94d12ebad87/assets/pdf/Benitez_Zettersten_Wojcik_2020.pdf), Experiments 2–3, pp. 8–13.

Researchers randomly assigned participants to practise novel word–object pairings in different orders, then gave an immediate two-choice test. In a museum sample of 80 children aged 4–7, the difference was inconclusive (interleaved 64%, massed 67%, p = .45). Among 90 undergraduates in three groups, massed practice beat interleaved (86% versus 68%, 30 per group, p < .001).

To reproduce, average test accuracy by condition in [the data](https://github.com/mzettersten/crossSitRep/blob/f1a0e9c638c2f741976e63c37ca69020d2037cad/data/CrossSitRep_allData.csv) after the [children's side-bias exclusion](https://github.com/mzettersten/crossSitRep/blob/f1a0e9c638c2f741976e63c37ca69020d2037cad/analysis/CrossSitRep.Rmd#L41-L56). Repetition gaps also differed. Neither experiment tested delayed strategy selection. Partial NSF support, conflict status **unverified**.

## Does the selector already mix methods?

**No guarantee.** At `d7bb5ef`, [scoreCandidates](../../packages/core/src/selector/score.ts) skips candidates below the [C39](../parameters.md#c39) prerequisite guardrail. Each eligible untaught item gets a lesson followed by a worded question. Taught items compete across practice formats. The score includes direct prerequisite credit when enabled and divides expected marks gained by expected minutes. For items with memory, [FSRS](../../packages/core/src/model/fsrs.ts) handles same-day reviews and [C37](../parameters.md#c37) controls projected future reviews. A fresh memory can reduce the value of another review. Nothing requires a different method next.

**Strong evidence for the calculation, none for the cost's size.** To reproduce [#351](https://github.com/Mosaic-Labs-Dev/vanilla/issues/351), use the [re-orientation test](../../packages/core/test/score.test.ts) with its mean ability estimates and worded candidates. Compare each candidate with itself at session start, keeping teaching and switching costs enabled. Repeat with `hopsFrom` starting at each end of the prerequisite link. The [default assumptions](../../packages/core/tunables.yaml) are [B19](../parameters.md#b19) = 0.5 minutes per hop and [C58](../parameters.md#c58) = 3 hops, both **unverified**.

| Previous → candidate | Hops charged | Extra minutes measured in the score |
|---|---|---|
| Same item | 0 | 0 |
| Direct prerequisite → dependent, or reverse | 1 | 0.5 |
| Either endpoint → disconnected item | Cap of 3 | 1.5 |

The switch affected the time denominator. Expected marks gained stayed unchanged for each candidate. Two methods can compete even if the graph has no path between them. [ADR-0019](../decisions/0019-similar-to-edges.md) rejected similarity edges for v1. [ADR-0072](../decisions/0072-selector-v1-working-choices.md) describes the prerequisite traversal. The probe tests the shared score. Session wiring is separate ([#285](https://github.com/Mosaic-Labs-Dev/vanilla/issues/285)).

## How to test the recommendation

[Simulator run 002](../evidence/simulator-run-002.md) reported no wins and four losses across 18 cells for the combined cost comparison (16 simulated students per cell). The [policy switch](../../packages/sim/src/policies.ts) removes teaching, re-teaching and switching costs together. The [simulated student](../../packages/sim/src/students.ts) starts with the selector's own hop cost. The [answer model](../../packages/sim/src/simulate.ts) charges for distance but has no learning gain for telling competing methods apart. This internal comparison gives **no evidence** for an isolated switch cost or interleaving benefit. [Run 003](https://github.com/Mosaic-Labs-Dev/vanilla/issues/115) calls for an inconclusive verdict where a model reuses the same guesses.

- Identify practice opportunities by the choice a problem requires. Keep repetitions, methods, instruction and feedback comparable. Compare mixed practice with blocks and with equally spaced practice using unrelated fillers. Include a control where the problem names the method. Measure method choice separately from execution on delayed, unseen, uncued problems. A gain confined to uncued choices would support discrimination.
- Check run length by method, missed opportunities to switch, within-method gaps and time lost after switches. Estimate extra time against each student's own expected answer time, accounting for difficulty and format. Separate instruction and feedback minutes ([#371](https://github.com/Mosaic-Labs-Dev/vanilla/issues/371)). Keep these estimates local. Identifying pairs for explicit comparison tasks is separate ([#367](https://github.com/Mosaic-Labs-Dev/vanilla/issues/367)).
- Before proposing new scoring behaviour, test against the current rule with matched dates, study minutes and seeds. Vary true switch costs independently and include worlds where mixing helps, has no effect or hurts. Require an improvement under every student model as specified by [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) and report each exam horizon separately. [ADR-0065](../decisions/0065-teaching-and-switching-cost-time.md) requires a new ADR for a pair gain. No study here supplies that gain.
