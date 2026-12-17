# Does a connected first question buy more learning time?

**A better forecast can cost exam marks.** In the comparison where diagnostic questions teach nothing, a 15-question diagnostic prioritising advanced items reduced squared forecast error relative to immediate practice in the matched example below. It left 15 fewer slots for practice. With equal diagnostic lengths, both targeting methods leave the same time. Keep the [C6 range](../parameters.md#c6) as the accepted comparison design. Its optimality remains unverified. Leave [C16](../parameters.md#c16) open. See [proposed ADR-0110](../decisions/0110-placement-evidence.md) and [review #478](https://github.com/Mosaic-Labs-Dev/vanilla/issues/478).

## A check against real responses

In the public geometry data below, only one of 11 allowed angle knowledge states includes the fifth problem. That state includes all four others. Problems three and four each occur in five states. A problem with many implications need not split the states evenly.

| Occasion | Missed problem 4 among those passing 5 | Missed 4 among those missing 5 | Patterns outside the state list |
|---|---|---|---|
| Before the lesson | 40/151 | 355/649 | 84/800 |
| After the lesson | 30/195 | 248/605 | 76/800 |

Passing the advanced problem supplies evidence about its prerequisite, yet treating every such answer as proof would miss real errors. These are repeated measures on the estimation sample. Response errors and an imperfect state model are both possible.

**Source checked 16 December 2026.** Florian Wickelmaier, Juergen Heller, Julian Mollenhauer and Paul Doerrbecker (2026), *Probabilistic Knowledge Structures*, CRAN pks 0.8-0, [geometry documentation][geometry] and [aggregate data][data]. The package attributes the study to K. Lakshminarayan (1996), *A hybrid latent trait and latent class model of learning*, UC Irvine MBS 96-07. Of 959 undergraduates answering high-school geometry problems before and after a lesson, only 800 estimation cases are published here. We checked the aggregate counts and state rows directly. The underlying report and held-out cases were unavailable. Strong evidence for these counts, weak transfer to generated exam questions. The study does not randomise placement policies.

Recount with pks 0.8-0 using the equivalent R expressions below. The audit read the archived binary arrays directly.

```r
data(hsgeometry, package = "pks")
y <- angles$N.R
p <- rownames(y)
for (i in c("1", "0")) {
  selected <- substr(p, 5, 5) == i
  print(colSums(y[selected & substr(p, 4, 4) == "0", ]))
  print(colSums(y[selected, ]))
}
colSums(y[!p %in% rownames(angles$K), ])
colSums(angles$K)
```

## Equal-time comparison

Run from the root with Node 24 and the workspace dependencies.

```sh
node --conditions=development --import tsx packages/sim/src/placement-report.ts
```

The [report](../../packages/sim/src/placement-report.ts) emits one JSON line per learner and treatment. There are 2,688 rows but only **16 paired learners**, using the cohort size of [run 002](../evidence/simulator-run-002.md). The pilot is descriptive. Never treat the rows as independent replicates.

- [Synthetic map](../../packages/sim/src/placement-world.ts). Use two upper C6 lengths of material, 30 equal-mark items. Divide the three topics from [#286](286-initial-uncertainty.md) into groups of five, the difference between the C6 endpoints. In each group the last item needs the other four. Hold the evidence-world learner, known standard-normal difficulties, shuffled ties and tutor map fixed. For map error take only the hidden graph from [wrong-prerequisites](../../packages/sim/src/students.ts). Half the edges are at its 0.65 removal boundary and half at full confidence. These are stress inputs. The experiment isolates graph error in exam scoring. Direct response probabilities have no graph term.
- [Trial](../../packages/sim/src/placement-study.ts). Use one worded slot per item in the time budget, with repeats allowed. Each slot costs B3's 1.5 minutes, including any learning effect by assumption. Each arm has 45 minutes. No extra feedback time, daily scheduling or breaks. Immediate study spends every slot on the largest predicted direct increase in success probability at the current mean after a B9 shift. It is a common practice control, separate from the production selector.
- Placement asks the most uncertain item. Break ties by the shuffled order or first favour more direct prerequisites, retaining that order within ties. All untested widths stay equal under [ADR-0038](../decisions/0038-untested-items-stay-uncertain.md), so the fixed-length paths reduce to order comparisons. Use Bayesian updates and test both no sharing and adding the full change in estimated mean to untested direct prerequisites. These endpoints do not set C1. Use either no learning in placement or the same learning as practice. Practice adds the simulated learner's evidence-world delta to the hidden ability and B9 to the estimated mean.
- Independently seed responses by learner, item and attempt. After study, probe every item once using a fresh common draw without updating. The same draw can produce different outcomes after learning. Report binary log loss in nats and mean squared error against the true direct probabilities. Neither is a calibration curve. Score the same 30-mark exam using the hidden prerequisite graph and unit recall on every item to isolate ability and graph effects.
- In the variable-length arm, before asking the next target, compute the expected reduction in its variance per minute. Weight both possible posteriors by the integrated predictive probabilities. Stop if the rate is at most that of a second centred question after a correct first answer at B1 = 1.5 and C13 = 1. This reproducible stress reference gives 0.235776 squared logits per minute. It has no standing as a deployment criterion. At the cap report censoring if no stop occurred.

## Results

Matched map, width 1.5, full direct nudges, no learning during the diagnostic. Average over the 16 learners. Lower loss and squared error are better. The last column counts learners reaching the cap without an earlier rate stop.

| Targeting and rule | Questions | Exam marks | Log loss | Squared error | Censored |
|---|---:|---:|---:|---:|---:|
| Immediate practice | 0 | 8.24045 | 0.56938 | 0.04776 | — |
| Uncertainty, 10 | 10 | 8.02953 | 0.56086 | 0.04739 | — |
| Connected, 10 | 10 | 7.99394 | 0.57276 | 0.04428 | — |
| Uncertainty, 15 | 15 | 7.88179 | 0.57072 | 0.04696 | — |
| Connected, 15 | 15 | 7.87364 | 0.56894 | 0.04317 | — |
| Uncertainty, rate | 13.1875 | 7.95621 | 0.57484 | 0.04774 | 12 |
| Connected, rate | 10.875 | 7.97578 | 0.57645 | 0.04421 | 6 |

- Connected targeting at 15 won on marks for 7/16 learners, with differences from −0.117 to +0.128. Under hidden map error it won 9/16 yet averaged −0.00406 marks relative to uncertainty alone. With sharing disabled on the matched map, the difference instead averaged +0.01135.
- If diagnostic questions teach as much as practice, uncertainty at 10 reaches 8.28295 marks, above immediate study. Connected targeting at 10 reaches 8.13721. This reversal makes feedback and time assumptions material.
- All four early uncertainty stops and all ten early connected stops left another unasked question above the rate reference. Check `missedAlternative` in the output. At width 1 both arms stop before asking anything. At width 2 every run reaches 15 without crossing. A low rate on one proposed item cannot establish exhaustion of the map.

### When does placement beat immediate practice?

Compare the mean marks of the same 16 learners in each arm to immediate practice in its own setting. There are 72 contrasts per teaching assumption, from two hidden maps, three starting widths, two sharing settings, two targeting rules and three stopping rules. Use the unrounded means from the report, grouping by these fields and feedback. The reference has a zero cap.

| Diagnostic teaching assumption | Diagnostic wins | Ties | Immediate practice wins |
|---|---:|---:|---:|
| No teaching | 0 | 8 | 64 |
| Same teaching effect as practice | 19 | 8 | 45 |

All ties have width 1 and a rate rule that stops before the first question. The paths then coincide. Feedback can reverse the comparison, even with equal study time. These are related scenarios on the same learners. The counts cannot estimate the probability of a benefit for a new learner.

## What can transfer

Two software sources checked 16 December 2026 separate the mechanics of estimating precision from decisions about learning. Neither is a clinical or classroom validation. Financial conflicts for the sources above and below are unverified.

- D. Magis, G. Raiche and J. R. Barrada (2022), [catR 3.17][catr], CRAN. [Expected posterior variance][epv] weights outcomes at a point estimate. [Stopping code][stop] distinguishes length, precision, classification and information. Strong evidence about this implementation. No learner sample, graph degree or instructional cost.
- P. Chalmers (2026), [mirtCAT 1.15][mirt], CRAN. In a [100-item simulation][example], [published results][results] show one pattern taking 7, 16 and 29 items at progressively tighter precision targets. A 20-item cap left standard error 0.279 above the 0.2 goal. We read the code and output without rerunning the packages. Strong for the example, weak for transferring a stopping time.

- E. Cosyn, H. Uzun, C. Doble and J. Matayoshi (2021), [*A practical perspective on knowledge space theory: ALEKS and its data*, PDF p. 8](https://www.mheducation.com/content/dam/mhe/research/prek-12/essa-tier-4/aleks-practical-perspective-knowledge-space-theory.pdf#page=8). The McGraw Hill/ALEKS authors describe a cap of 30 questions per initial assessment. One randomly selected question is reserved for validation and does not affect placement, leaving up to 29 adaptive questions. Typical classification cutoffs are strictly above 80% for likely mastery and strictly below 20% for likely non-mastery. Items still unclassified at the cap are uncertain. We checked the [author preprint, pp. 7 and 9][aleks] and [archived text, PDF p. 8 including the cover][aleks-archive] on 16 December 2026. These describe the same system. Evidence for transferring the settings to this tutor is **weak**. [ADR-0012](../decisions/0012-placement-diagnostic.md) records the team's choice of [10 to 15 questions](../parameters.md#c6). [C16](../parameters.md#c16) remains unset.

For [#110](https://github.com/Mosaic-Labs-Dev/vanilla/issues/110), compare continuous forecasts against any proposed classification at the decisions they would change. Test the best remaining information rate against immediate practice, assess generated questions with independent marks and measure time including feedback. The pilot omits real maps, question error, forgetting, imported knowledge and most student variants. It cannot satisfy [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) for shipping a new rule.

[aleks]: https://github.com/jmatayoshi/jmatayoshi.github.io/blob/2c0e00b8ce7e03934b94b7e428ff6f989786f6c0/publications/JMP2021_KST_ALEKS_preprint.pdf#page=7
[aleks-archive]: https://github.com/pacosql/Train/blob/5d34f8edccb02a60278f25ae8d4ead1344b13f83/mates10/fuentes/text/c313faef-8cee-4744-a4c0-bb354ef1611a/texto.txt#L283-L302
[geometry]: https://github.com/cran/pks/blob/5ea57be3e028674d66741472ba8d7e0602909d58/man/hsgeometry.Rd
[data]: https://github.com/cran/pks/blob/5ea57be3e028674d66741472ba8d7e0602909d58/data/hsgeometry.rda
[catr]: https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/DESCRIPTION
[epv]: https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/R/EPV.R#L4-L12
[stop]: https://github.com/cran/catR/blob/112a2efb6621fed446a5df4b1467e4bfe937ab81/R/checkStopRule.R#L1-L29
[mirt]: https://github.com/cran/mirtCAT/blob/13cc40a7d327e4be24e265327b7a4e276570b088/DESCRIPTION
[example]: https://github.com/cran/mirtCAT/blob/13cc40a7d327e4be24e265327b7a4e276570b088/vignettes/stopping-rules.Rmd#L18-L115
[results]: https://github.com/cran/mirtCAT/blob/13cc40a7d327e4be24e265327b7a4e276570b088/inst/doc/stopping-rules.html#L420-L438
