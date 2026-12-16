# How much does a wrong answer with feedback teach?

**Proposed research for [#70](https://github.com/Mosaic-Labs-Dev/vanilla/issues/70), 2026-12-16.** [C62](../parameters.md#c62) is the share c of a question's learning gain that a wrong answer earns when the student then sees feedback. [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md) uses it as **question gain = δ × m_f × (P + (1 − P) × c)**. The selector's default is 0.5, a guess. The simulator's evidence world already sets the truth to 1 ([students.ts](../../packages/sim/src/students.ts), `EVIDENCE.wrongAnswerShare`).

**Short answer.** No study found estimates c. The best-controlled comparison (Kornell et al. 2015) found small effects in **opposite directions** in two experiments on word pairs, so it makes parity (c = 1) a plausible scenario to test, not an estimate. Feedback after an error clearly teaches something (Pashler et al. 2005, Fazio et al. 2010), but that compares feedback with no feedback, not wrong with right. C62 stays **unverified** and TBD at 0.5. The simulator should sweep c over 0, 0.5 and 1, with 1 as a parity scenario, not a preferred centre.

## What the model needs

c compares two **gains in ability** from one attempt each: after a wrong answer plus feedback, and after a right answer. Studies instead report later recall by condition. Three things separate the two:

1. **Selection.** Items a student gets wrong are, on average, harder for that student. Comparing later recall of wrong and right items mixes the effect of the attempt with that difference, unless success is assigned at random.
2. **Starting point.** A right answer starts from a high chance; a wrong one from a low chance. Equal later recall means very different gains on any scale.
3. **Scale.** Recall proportions are not logits. Converting a difference in proportions into a logit gain needs the pre-attempt level, which most studies do not report per item.

Only studies that assign success at random address the first point. None found addresses the second and third for our question types.

## Evidence

**Kornell, N., Klein, P. J. & Rawson, K. A. (2015). [Retrieval attempts enhance learning, but retrieval success (versus failure) does not matter](https://doi.org/10.1037/a0037850). Journal of Experimental Psychology: Learning, Memory, and Cognition 41(1), 283–294.** The design and directions below follow the [authors' copy](https://sites.williams.edu/nk2/files/2011/08/Kornell.Klein_.Rawson.2015.pdf) as read in an earlier review of this note; that copy returned 403 on 2026-12-16, so the per-experiment figures in the table (n, means, d, F, p) are **unverified** against the paper. Every item first got a 4 to 6 second retrieval attempt. Then, at random, either the whole answer was shown to **copy** (the "failure" condition) or a strong **fragment** was shown to complete (near-certain "success"). Word pairs; final test about 2 minutes later (3a also 24 hours).

| Experiment | n | Copy (failure, then answer) | Fragment (success) | Direction |
|---|---:|---:|---:|---|
| 3a | 35 | figure only | figure only | No difference, F(1, 33) = 0.02, p = .90 |
| 3b | 254 | 0.60 | 0.62 | Success slightly ahead, d = 0.09, p = .02 |
| 6 | 59 | 0.74 | 0.66 | Failure ahead, d = 0.35, p = .02 |

The authors read these together as "retrieval success per se" not mattering; the effects are small and point both ways. The design removes selection, but "success" here means completing a cued fragment, not answering a question unaided, and the outcome is recall minutes later, not a gain in ability. **Weak** support for parity as a scenario; **none** for a value of c or for exam questions.

**Pashler, H., Cepeda, N. J., Wixted, J. T. & Rohrer, D. (2005). [When does feedback facilitate learning of words?](https://doi.org/10.1037/0278-7393.31.1.3) Journal of Experimental Psychology: Learning, Memory, and Cognition 31(1), 3–8.** 258 online participants learned 20 Luganda–English word pairs and were tested a week later. Showing the answer after an error raised one-week retention of those items by about 494% relative to no feedback. Feedback made little difference for items answered correctly. Read from the [author's copy](https://www.yorku.ca/ncepeda/publications/PCWR2005.pdf). **Strong** that a wrong answer **without** feedback teaches close to nothing for this material (so c depends on feedback, which every question in this tutor gives). It does not compare wrong-with-feedback against right.

**Fazio, L. K., Huelser, B. J., Johnson, A. & Marsh, E. J. (2010). [Receiving right/wrong feedback: consequences for learning](https://doi.org/10.1080/09658211003652491). Memory 18(3), 335–350.** Three experiments (48, 72 and 92 analysed participants) on prose facts and word pairs. Read from the [PubMed Central copy](https://pmc.ncbi.nlm.nih.gov/articles/PMC4073309/). Final-test recall, answer feedback, no restudy:

| Experiment | Initially wrong, then shown the answer | Initially right, shown the answer | Initially wrong, no feedback |
|---|---:|---:|---:|
| 1 (prose facts) | 0.79 | 0.85 | 0.18 |
| 2 (word pairs) | 0.56 | 0.88 | 0.09 |
| 3 (word pairs) | 0.28 | 0.79 | 0.03 |

Wrong items end well below right items in two of three experiments, but these are selected, not assigned: the wrong items were harder for those people. Answer feedback after an error raised final recall well above the no-feedback condition (0.28 to 0.79 against 0.03 to 0.18). That is a feedback-versus-no-feedback contrast. **Moderate** that feedback after an error produces substantial learning; **none** for the ratio c.

**Rowland, C. A. (2014). [The effect of testing versus restudy on retention](https://doi.org/10.1037/a0037559). Psychological Bulletin 140(6), 1432–1463.** As in ADR-0066: with feedback, the testing effect was g = 0.73 and did not depend on initial success; without feedback it rose with success (0.03 at 50% or less to 0.56 above 75%). The issue red team notes that the success bands come from conditions without feedback, so this pooled result is consistent with parity but cannot establish it. **Moderate**, study-level.

Not re-read for this note: Kornell, Hays & Bjork (2009, [doi:10.1037/a0015729](https://doi.org/10.1037/a0015729)), where unsuccessful attempts followed by the answer beat reading for the same time. That favours c near or above 1 relative to study, not relative to a correct answer. Metcalfe (2017) was not checked.

## Converting to c

No study reports a per-attempt logit gain for wrong and right answers on the same items with success randomised. The randomised comparison (Kornell et al. 2015) gives small differences in both directions on recall minutes later. Reading that as c ≈ 1 would rest on:

- word-pair and fact recall, not multi-step or worked exam questions (**unverified** transfer);
- students reading the feedback. The tutor-log study cited in the issue suggests fast, inaccurate students gain little from failures, but screen time alone cannot show that the feedback was read ([issue red team](https://github.com/Mosaic-Labs-Dev/vanilla/issues/70#issuecomment-7757457195), row 4). This stays a hypothesis;
- a mixed result with no equivalence test, which is not evidence of equality;
- recall a few minutes later standing in for a gain in ability.

So parity is a scenario worth testing, not an estimate.

## Recommendation

- **C62 stays TBD** at 0.5, a guess. The evidence here does not support moving the prior's centre; it supports testing a wide range.
- **Simulator range:** sweep c over 0, 0.5 and 1 in both the truth and the selector (run 001 already covers 0 to 1 in the truth; [run 001 sweeps](../evidence/simulator-run-001.md) moved mean marks from 4.15 to 4.81). Report the mismatch cells, truth 1 with selector 0.5 and the reverse, because those show how much a wrong prior costs.
- **Data to collect:** both sides of the ratio. For every first attempt, right or wrong: the outcome, the item's estimated difficulty and the student's ability estimate before it, the time to the next attempt on that item, and that next outcome. Time on the feedback screen can be logged, but it cannot show that the feedback was read. Fitting c per student would also need assumptions that are not settled here: that learning and ability evidence can be separated in the update, that forgetting over the gap is modelled the same for both paths, and that a wrong answer's feedback is processed.

## Sources and access

Checked 2026-12-16. Pashler et al. (2005) and Fazio et al. (2010) were read from the author's and PubMed Central copies; Kornell et al. (2015): the design and directions come from the authors' full-text copy as read in an earlier review; on 2026-12-16 that copy returned 403 and the publisher and index pages were gated, so the table's figures are **unverified**. The conclusion (parity is a scenario, not an estimate) does not depend on them. Rowland (2014) figures are as cited in ADR-0066.
