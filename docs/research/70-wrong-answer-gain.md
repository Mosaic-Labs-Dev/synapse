# How much does a wrong answer with feedback teach?

**Proposed research for [#70](https://github.com/Mosaic-Labs-Dev/vanilla/issues/70), 2026-12-16.** [C62](../parameters.md#c62) is the share c of a question's learning gain that a wrong answer earns when the student then sees feedback. [ADR-0066](../decisions/0066-prior-learning-gain-per-format.md) uses it as **question gain = δ × m_f × (P + (1 − P) × c)**. The selector's default is 0.5, a guess. The simulator's evidence world already sets the truth to 1 ([students.ts](../../packages/sim/src/students.ts), `EVIDENCE.wrongAnswerShare`).

**Short answer.** The best-controlled evidence points to **parity**: when the answer is shown after a failed attempt, later recall is about as good as after a successful attempt. That supports c near 1 for simple recall material. It does **not** identify a per-attempt logit gain ratio for multi-step exam questions, so C62 stays **unverified** and TBD. The simulator should keep sweeping c across 0 to 1, with 1 as the evidence-leaning setting and 0.5 as the selector's mismatched default.

## What the model needs

c compares two **gains in ability** from one attempt each: after a wrong answer plus feedback, and after a right answer. Studies instead report later recall by condition. Three things separate the two:

1. **Selection.** Items a student gets wrong are, on average, harder for that student. Comparing later recall of wrong and right items mixes the effect of the attempt with that difference, unless success is assigned at random.
2. **Starting point.** A right answer starts from a high chance; a wrong one from a low chance. Equal later recall means very different gains on any scale.
3. **Scale.** Recall proportions are not logits. Converting a difference in proportions into a logit gain needs the pre-attempt level, which most studies do not report per item.

Only studies that assign success at random address the first point. None found addresses the second and third for our question types.

## Evidence

**Kornell, N., Klein, P. J. & Rawson, K. A. (2015). [Retrieval attempts enhance learning, but retrieval success (versus failure) does not matter](https://doi.org/10.1037/a0037850). Journal of Experimental Psychology: Learning, Memory, and Cognition 41(1), 283–294.** Six experiments. After a retrieval attempt, otherwise equivalent items were randomly assigned to be retrieved successfully or not (copied), and the answer was then shown. Experiments 3a, 3b and 6 found no reliable advantage for success over failure followed by feedback. Read from the [PubMed abstract](https://pubmed.ncbi.nlm.nih.gov/25329079/); materials, delays and sample sizes are **unverified**. **Moderate** support for c ≈ 1 on recall material, because it is the only design here that removes selection. **Weak** transfer to exam questions.

**Pashler, H., Cepeda, N. J., Wixted, J. T. & Rohrer, D. (2005). [When does feedback facilitate learning of words?](https://doi.org/10.1037/0278-7393.31.1.3) Journal of Experimental Psychology: Learning, Memory, and Cognition 31(1), 3–8.** 258 online participants learned 20 Luganda–English word pairs and were tested a week later. Showing the answer after an error raised one-week retention of those items by about 494% relative to no feedback. Feedback made little difference for items answered correctly. Read from the [author's copy](https://www.yorku.ca/ncepeda/publications/PCWR2005.pdf). **Strong** that a wrong answer **without** feedback teaches close to nothing for this material (so c depends on feedback, which every question in this tutor gives). It does not compare wrong-with-feedback against right.

**Fazio, L. K., Huelser, B. J., Johnson, A. & Marsh, E. J. (2010). [Receiving right/wrong feedback: consequences for learning](https://doi.org/10.1080/09658211003652491). Memory 18(3), 335–350.** Three experiments (48, 72 and 92 analysed participants) on prose facts and word pairs. Read from the [PubMed Central copy](https://pmc.ncbi.nlm.nih.gov/articles/PMC4073309/). Final-test recall, answer feedback, no restudy:

| Experiment | Initially wrong, then shown the answer | Initially right, shown the answer | Initially wrong, no feedback |
|---|---:|---:|---:|
| 1 (prose facts) | 0.79 | 0.85 | 0.18 |
| 2 (word pairs) | 0.56 | 0.88 | 0.09 |
| 3 (word pairs) | 0.28 | 0.79 | 0.03 |

Wrong items end well below right items in two of three experiments, but these are selected, not assigned: the wrong items were harder for those people and started near zero. Read as gains from the starting point, a wrong answer with feedback took recall from about the no-feedback level (0.03 to 0.18) to 0.28 to 0.79, a large gain. **Moderate** that feedback after an error produces substantial learning; **none** for the ratio c, because the right items' pre-attempt level is unknown.

**Rowland, C. A. (2014). [The effect of testing versus restudy on retention](https://doi.org/10.1037/a0037559). Psychological Bulletin 140(6), 1432–1463.** As in ADR-0066: with feedback, the testing effect was g = 0.73 and did not depend on initial success; without feedback it rose with success (0.03 at 50% or less to 0.56 above 75%). The issue red team notes that the success bands come from conditions without feedback, so this pooled result is consistent with parity but cannot establish it. **Moderate**, study-level.

Not re-read for this note: Kornell, Hays & Bjork (2009, [doi:10.1037/a0015729](https://doi.org/10.1037/a0015729)), where unsuccessful attempts followed by the answer beat reading for the same time. That favours c near or above 1 relative to study, not relative to a correct answer. Metcalfe (2017) was not checked.

## Converting to c

No study reports a per-attempt logit gain for wrong and right answers on the same items with success randomised. The randomised comparison (Kornell et al. 2015) found no reliable difference in later recall, which on a common starting point means about the same gain, so c ≈ 1. That is the only route from evidence to a number and it rests on:

- word-pair and fact recall, not multi-step or worked exam questions (**unverified** transfer);
- students reading the feedback. The tutor-log study cited in the issue suggests fast, inaccurate students gain little from failures, but screen time alone cannot show that the feedback was read ([issue red team](https://github.com/Mosaic-Labs-Dev/vanilla/issues/70#issuecomment-7757457195), row 4). This stays a hypothesis;
- a null result, which is not evidence of exact equality.

## Recommendation

- **C62 stays TBD.** Keep the selector's prior at 0.5 until a decision changes it; this note supports a decision review proposing a prior centred near 1 with a wide spread, fitted per student once there are enough answers after errors.
- **Simulator range:** sweep c over 0, 0.5 and 1 in both the truth and the selector (run 001 already covers 0 to 1 in the truth; [run 001 sweeps](../evidence/simulator-run-001.md) moved mean marks from 4.15 to 4.81). Report the mismatch cells, truth 1 with selector 0.5 and the reverse, because those show how much a wrong prior costs.
- **Data to collect:** for each wrong answer, the next answer on the same item and the time on the feedback screen. That is enough to fit c per student once the student model can separate learning from ability evidence.

## Sources and access

Checked 2026-12-16. Pashler et al. (2005) and Fazio et al. (2010) were read from the author's and PubMed Central copies; Kornell et al. (2015) from its abstract only. Rowland (2014) figures are as cited in ADR-0066.
