# What gain is worth detecting at equal study time?

[Research #389](https://github.com/Mosaic-Labs-Dev/vanilla/issues/389) · [Simulator design](../decisions/0055-simulate-before-shipping-selection-rules.md) · [Proposed C73](../parameters.md#c73) · [Decision #390](https://github.com/Mosaic-Labs-Dev/vanilla/issues/390)

## Question

What difference in expected marks on a held-out exam would justify changing the study policy for the same study time? The [paired design](320-simulator-intervals.md) asks whether an improvement can be distinguished from zero. Its historical replication target describes an earlier comparison. It cannot tell us which improvement a student values.

**Recommendation.** Leave the planning gain open in #390. A one-mark increase can remove a grade cap or leave a grade unchanged. Under the assumptions below, powering the same comparison for one mark instead of 3.49 would take over twelve times as many runs.

Read 16 December 2026. Scope is a purposive check of public assessment rules and classroom evidence against a universal threshold. No new learner or private paper data. The three course documents below were retrieved in full at the pinned revisions. Each is a primary syllabus for one offering, written by the people setting the rules, without a learner sample, control, measured compliance, age distribution, independent peer review or verified conflict disclosure. They give strong evidence about what is printed, weak evidence about transfer to other courses and none about learner preferences. These counterexamples cannot estimate prevalence.

## A letter boundary can move either way at the same mean gain

University of California, Berkeley, CS 61BL staff (Summer 2023), *About*, [Grading, lines 266–380](https://github.com/cs61bl/su23/blob/423dfdaa9061dd54c697d0a4106c4d7ada77dacd/about.md#L266-L380) and [Final Exam Percentile Clobbering, lines 242–254](https://github.com/cs61bl/su23/blob/423dfdaa9061dd54c697d0a4106c4d7ada77dacd/about.md#L242-L254). Introductory computer science. Final contributes 54 of 300 course points. The published B−, B and B+ bins begin at 205, 225 and 245 course points. A higher final percentile can also improve midterm credit. The text mentions both one and two midterms, so avoid inferring a replacement algorithm. Use the grading table and explicitly hold replacement inactive.

Construct three equally weighted outcomes at the same study time. Hold all nonfinal credit at 190 course points per case, with no change through the replacement rule or extra credit. Values below are hypothetical **contributions** from a final, out of 54. No claim about raw-score granularity.

| Scenario | Final contributions | Course totals | At least B |
| --- | --- | --- | --- |
| Incumbent | 34, 35, 40 | 224, 225, 230 | 2/3 |
| Uniform gain | 35, 36, 41 | 225, 226, 231 | 3/3 |
| Uneven gain | 34, 34, 44 | 224, 224, 234 | 1/3 |

Both alternatives add three points in total, one on average, equivalent to 100/54 marks on a linearly rescaled final out of 100. The same starting distribution and mean gain allow opposite changes in crossing the boundary. Even with no losses, (34, 35, 43) has the same gain with no change at the boundary. A constant improvement on every script would exclude a falling share. A positive mean alone imposes no such condition. The example does not estimate crossing frequencies or assign utility to a B.

## Two other settings

- Ramon Lawrence, University of British Columbia Okanagan (January 2023), *COSC 404 — Database System Implementation*, [Marking and Evaluation, lines 39–48](https://github.com/rlawrenc/cosc_404/blob/62f89f554dd5928bc743f6f6df2946eef59fde5b/README.md#L39-L48). The two midterms count 15% each and the final 35%. A combined exam grade below 50% caps the overall grade at 45. Hold both midterms at 50/100. With the stated weights and no intermediate rounding, combined exam percentage is (15 × 50 + 15 × 50 + 35 × final) / 65. A final moving 49 → 50 removes the cap. Moving 60 → 61 leaves it inactive. Both add 0.35 percentage points to the initial weighted course total. Reaching the exam requirement does not guarantee a pass. Rounding and actual outcomes unverified.
- MIT OpenCourseWare (Spring 2007), *6.002 Circuits and Electronics*, [Syllabus, lines 96–117](https://github.com/mitocwcontent/6.002-spring-2007/blob/4d7eed6bdd8b2f87640624efec5518eed4046e80/content/pages/syllabus.md#L96-L117), [course metadata](https://github.com/mitocwcontent/6.002-spring-2007/blob/4d7eed6bdd8b2f87640624efec5518eed4046e80/data/course.json). This older undergraduate EE course gives the final 40% of the initial grade. Staff discussion can change a borderline grade. Incomplete labs cost one letter. Relevant subject for the archived electronics simulation, but a different course with no link to the private rubric. An exam-only numerical cutoff cannot recover the course decision.

## How big is a question?

Indian Institute of Science, Bengaluru (2024), *Graduate Aptitude Test in Engineering 2024, Data Science & Artificial Intelligence (DA), Final Answer Key*, [both pages, public archive](https://github.com/DS-AI-GATE/dsai-gate/blob/425b38323fc20465e5bc707ec3a4a43c224e13a5/PYQ/DA.PYQ.Keys.2024.pdf), [checksum manifest](https://github.com/DS-AI-GATE/dsai-gate/blob/425b38323fc20465e5bc707ec3a4a43c224e13a5/PYQ/SHA256SUMS). Full archived primary key, no publisher cross-check. Inspected both rendered pages and counted the Mark column for consecutive question numbers 1–65. Questions 1–5 and 11–35 carry one mark each. Questions 6–10 and 36–65 carry two each. Total 30 × 1 + 35 × 2 = 100 nominal marks. Q59 says MTA and remains in the nominal total. No assumptions about penalties, net attainable increments, discrimination or award practice. SHA-256 3dc72f5afde9eb2e87607c98d9e057a61ccd9ff798b6fe1ad831d1cee3cdb69d matches the archive manifest. Moderate for one archived key, none for a worthwhile gain. The issuer sets the rubric. No measured candidates, comparison group, ages, peer review or declared conflicts established here.

Even a binary one-mark item can contribute a fraction of one mark in expectation. Under an all-or-nothing award and no penalty that contribution changes by the change in success probability. The smallest nominal award gives no positive lower bound on a mean gain.

## Outcome and timing can reverse the ranking

Robert V. Lindsey, Jeffery D. Shroyer, Harold Pashler and Michael C. Mozer (2014), [Improving Students’ Long-Term Knowledge Retention Through Personalized Review](https://doi.org/10.1177/0956797613504302), *Psychological Science* 25(3), 639–647, p. 641 Fig. 2 and Table 1, p. 645, supplement pp. 1–5, 7 ([full article and supplement, archive](https://github.com/lucastamaraucv/M-IA/blob/cc5f74de1870edae3cb5ec911f97ba6f58f06533/MATEM%C3%81TICAS%20PARA%20LA%20INTELIGENCIA%20ARTIFICIAL/articulos%20metodologia%20estudio/tecnicas%20aceleradas%20de%20aprendizaje/LindseyShroyerPashlerMozer2014Published.pdf)). Peer-reviewed classroom experiment, one suburban Denver school, one instructor, six sections, 179 eighth graders, median age 13, Spanish. Funded by NSF and McDonnell Foundation, no conflicts declared. Checked full archival paper and supplement, including rendered Fig. 2 results and supplemental analysis.

Within pupils, 221 vocabulary clusters were counterbalanced across massed, generic spaced and personalised spaced schedulers. Schedulers alternated, matching offered review trials. Trials were self-paced and home practice varied. Exact minutes per strategy were not established. Of 172 initial cumulative examinees two were excluded. Follow-up had 176 takers. Each of the two cumulative tests covered a different balanced half of the clusters. At 28 days after the first test, the authors report 10.0% better retention under personalised versus generic review, a relative comparison. Personalised also led on the first cumulative test. Conversely, among 156 pupils completing the seven selected chapter quizzes, mean percentage correct was 89.4 massed, 87.2 generic and 88.1 personalised. The supplement reports an omnibus scheduler effect. Pairwise statistical significance on the chapter quizzes is unverified. The published massed-versus-personalised cumulative t and p values on p. 641 are internally inconsistent. Avoid using those inferential statistics.

Moderate for the scheduling contrasts on the trained material. Weak for transport to an unseen technical exam. Timing and content coverage changed together, so the reversal cannot isolate horizon. None for a minimum worthwhile gain. The reported percentage should not be read as that many exam marks per 100.

## Implication for C73

The simulator [normalises held-out weights](../../packages/sim/src/experiment.ts) and [sums weighted success chances](../../packages/sim/src/students.ts). A mean alone cannot identify the distribution of realised grades. Even for an individual at an expected score exactly on a boundary, getting that score with certainty and landing symmetrically above and below with equal probability give different chances of meeting it. Do not threshold expected scores to count passes. [Archive 002](../evidence/simulator-run-002/report-main.md) records a 3.49-mark difference that was printed for different-learner at three days, with 221 mean study minutes for full v1 and 215 for FSRS due-only. It provides neither an equal-time causal contrast nor a utility anchor. [Archive 001](../evidence/simulator-run-001.md#caveats) yielded only about 2 to 10 marks out of 100 after up to 60 hours in an overly harsh simulated world. No inspected primary evidence converts simulator marks into real grade probabilities.

Before confirmation, specify the course and horizon, comparable baseline, rubric and weighting, actual equal study budget and what a change costs or displaces. Have decision makers assess the smallest expected gain worth detecting, with examples near and away from boundaries, and the same average under concentrated gains and losses. Record who supplied the judgement, uncertainty, disagreements and whether any common target is acceptable. If expected gains can be arbitrarily small and any improvement is worthwhile at no other cost, there is no smallest positive gain. If no positive planning value can be justified, report attainable precision and power curves, leave C73 unresolved and defer confirmation. Use pilots to estimate variability and test feasibility independently of the judgement. The proposed superiority test still compares with zero. Record any tolerance for losses separately. No such tolerance follows from this analysis.

## What would smaller gains cost?

Use [proposed C72 and C73](../decisions/0101-simulator-intervals.md) for one prespecified comparison in one world. Six models at 3, 21 and 90 days give M = 18 required cells. A [rotation](../../packages/sim/src/experiment.ts) averages six paired differences, one student per paper. Each difference is candidate minus incumbent expected marks for the same student and paper. B rotations cost 6B pairs per cell and 2 × 18 × 6B individual policy runs across the grid, excluding pilots and sweeps. Elapsed time also depends on the policy, horizon and hardware.

The [run 002 main grid](../evidence/simulator-run-002/report-main.md) supplies two different inputs to [the #320 benchmark](320-simulator-intervals.md#how-many-paired-students). The smallest displayed gain over FSRS was 3.49 marks (different-learner, 3 days). The widest interval came from the teaching and switching costs contrast (different-learner, 90 days, −5.44 to 10.32). Invert its rounded half-width to bound the historical pair SD, then multiply by √15/6 as in #320. This gives S ≈ 10.38724 marks, an upper bound on a historical plug-in estimate of rotation SD. Sixteen pairs leave an incomplete rotation. The population SD is unknown. Halving the gain, using one mark and doubling S are illustrative sensitivity checks only.

Under independent, identically distributed normal rotation means within a cell, let q(B) be the probability its lower t limit fails to clear zero at the stated gain and SD. Take the first B with q(B) ≤ 0.025/18. If every cell has at least this gain and at most this SD, the probability all pass is at least 1 − 18q(B) by the union bound, even with shared seeds across cells. For the last column, suppose one required cell has exactly the stated inputs. Its power at the original 220 rotations caps the chance of passing all 18 at that fixed budget.

| Gain / 100 | Rotation SD | B | Pairs per cell | Two-policy runs | Joint power floor at B | Joint power ceiling at 220 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 3.49 | S | 220 | 1,320 | 47,520 | 97.583% | 99.87% |
| 1.745 | S | 871 | 5,226 | 188,136 | 97.510% | 69.88% |
| 3.49 | 2S | 871 | 5,226 | 188,136 | 97.510% | 69.88% |
| 1 | S | 2,647 | 15,882 | 571,752 | 97.500% | 29.52% |
| 1 | 2S | 10,583 | 63,498 | 2,285,928 | 97.502% | 10.58% |

Bounds are rounded for display. Halving the gain or doubling the SD halves the signal relative to noise. Either costs almost four times as many runs. For a one-mark gain at twice the spread, the benchmark budget would give at most about an 11% chance of joint success. If the required run is infeasible, report attainable power and leave confirmation pending. Raising the planning gain to fit the budget risks missing useful improvements.

Reproduce with Python and SciPy 1.17.0. The code checks the preceding rotation before rounding. For 3.49 at S, the miss probability falls from 0.00139392 at 219 to 0.00134282 at 220, crossing 0.025/18 ≈ 0.00138889.

```python
from itertools import count
from math import sqrt
from scipy.stats import nct, t

M, P, alpha, beta = 18, 6, .025, .025
d = 3.49
S = ((10.32 - (-5.44))/2 + .005)*sqrt(16)/1.96*sqrt(15)/P
for gain, sd in [(d,S), (d/2,S), (d,2*S), (1,S), (1,2*S)]:
    def miss(b):
        return nct.cdf(t.isf(alpha, b-1), b-1, gain*sqrt(b)/sd)
    B = next(b for b in count(2) if miss(b) <= beta/M)
    assert miss(B) <= beta/M < miss(B-1)
    print(gain, sd, B, P*B, 2*M*P*B, miss(B-1), miss(B),
          f"{1-M*miss(B):.3%}", f"{1-miss(220):.2%}")
```

For a new design, calculate B for each prespecified gain and independent pilot SD allowance, then take the largest for a common count. Include additional required worlds in M and revisit multiplicity if any of several candidates may qualify. Pilot uncertainty, t coverage for skewed or sparse outcomes, changes in papers or difficulty draws and model error are outside this conditional guarantee. The [current reporter](../../packages/sim/src/report.ts) uses 1.96 across student pairs. No historical verdict or runtime default follows from this calculation.
