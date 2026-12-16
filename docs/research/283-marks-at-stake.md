# Marks at stake per item before there are enough past papers

**Proposed research for [#283](https://github.com/Mosaic-Labs-Dev/vanilla/issues/283), 2026-12-16.** The selector multiplies each item's `marks` by the change in its exam-day chance ([score.ts](../../packages/core/src/selector/score.ts), [ADR-0003](../decisions/0003-objective-exam-marks-per-minute.md)). [ADR-0059](../decisions/0059-topic-weights-bayesian-update.md) (Proposed) sets topic shares from a syllabus prior updated by past papers, then splits a topic's marks among its items. This note checks the evidence behind the open pieces and recommends a method for 0, 1 and 2 papers so [#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61) does not need a placeholder.

**Short answer.** Use shares of 1 (no paper total), spread the prior **equally over `SyllabusTopic`s**, and drop the lecture-time nudge: the only source cited for it measures student achievement, not what exams cover, and with no syllabus the topics are already built from lectures. Keep κ = 1 paper and the 3-paper fitting threshold as labelled guesses. Spread a topic's prior mass equally over all its items, and drop marks on parts tagged to no item. A rolling-origin backtest on Electronics B (6 papers, 5 folds) supports past-paper frequency with a never-zero prior over an equal prior, but cannot fit κ.

## 1. Is a paper total needed?

No, within one course. Every `marks` value enters the score as a multiplier ([score.ts](../../packages/core/src/selector/score.ts), lines with `item.marks` and `dependent.marks`). The worth of a minute is the score of the last candidate that fits the time left, and the stop rule compares the best score with it ([pacing.ts](../../packages/core/src/selector/pacing.ts), `worthOfAMinute`, `stopSuggestion`), so scaling all marks by a constant changes no pick and no stop. Shares that sum to 1, as [past-papers.ts](../../packages/core/src/extraction/past-papers.ts) already produces, are enough. Several exams with different importance ([#175](https://github.com/Mosaic-Labs-Dev/vanilla/issues/175)) would need a per-exam scale; that is that issue's question.

## 2. The unit of the equal prior

ADR-0059 says "equal shares across the syllabus's learning outcomes", but [`SyllabusTopic`](../../packages/core/src/extraction/syllabus.ts) has topics and the lectures that cover them, no learning outcomes. The extractable unit is the **topic**: equal prior share 1/K over the K topics on the current syllabus. Without a syllabus, [`inferSyllabus`](../../packages/core/src/extraction/emergent-syllabus.ts) starts with one topic per lecture and merges neighbouring lectures with the same title. A merged topic gets one share, 1/K, not one share per lecture. In the full Electronics B run, 15 lecture files became 12 topics: lectures 4 and 5, lectures 7 and 8, and slides 01 and 02 each became one topic. So equal topic shares equal lecture shares only when no lectures merge.

## 3. The lecture-time nudge

ADR-0059 and [C18](../parameters.md#c18) justify a light nudge with an [opportunity-to-learn review](https://www.nko.nl/sites/nro/files/migrate/Opportunity-to-learn-instructional-alignment-and-test-preparation-a-research-review.pdf) citing Schmidt et al. (2001, *Why Schools Matter*, Jossey-Bass). Checked here: that study's outcome is **achievement gains on TIMSS items**, not how much of a test covers a topic. Textbook space related positively to gains; instructional time was only marginally significant in mathematics once other indicators were controlled, and significant in 2 of 30 countries without controls (review, pp. 37–41). Without controls, the pooled mathematics relationship was significant (p. 39), but that is still about achievement. The review's pooled opportunity-to-learn effect is about d = 0.44 on achievement (Table 1, p. 28). None of this says lecture time predicts exam coverage.

So the nudge has **no source** for its intended use, there are no lecture durations in the extracted data, and in the no-syllabus case the topics are built from the lectures already, so a nudge would partly count the lecture structure again. Recommendation: **no nudge** (size 0) until a backtest on real papers shows it helps. This does not reorder the accepted C3 method: lecture emphasis stays the last source, and it enters through the topic structure when there is no syllabus.

## 4. Practice and supervision questions

C18's "about half a paper's worth" has no source. Practice sheets are written by the same teachers as the exam, so they are plausibly informative, but no study measuring their agreement with later papers was found. Keep it as a labelled guess (**unverified**) and test it in the backtest ([#616](https://github.com/Mosaic-Labs-Dev/vanilla/issues/616)).

**How they combine with the syllabus prior.** Practice and supervision questions are tagged like a past paper, and their marks per topic count as λ papers' worth of evidence on top of the syllabus prior, with λ = 0.5 (C18):

share_k = (κ·m_k + λ·q_k + Σ_p w_p·marks_p,k) ÷ (κ + λ + Σ_p w_p·total_p)

All marks here are **shares of one paper**: a paper's full marks total 1, so marks_p,k and total_p are fractions, never printed marks. This is what makes κ and λ "papers' worth". With printed marks (say 100 per paper), κ = 1 would be negligible and the update would act like frequency alone, which fails in §7. w_p = 1, or [B12](../parameters.md#b12) for a paper from before the current syllabus or format. q_k is topic k's share of the **mapped** practice marks: parts tagged to no item are dropped and q is renormalised over the rest, so Σ_k q_k = 1 and matches the λ in the denominator. (Papers get the same correction the other way round, by shrinking total_p, §6.) m_k = 1/K. With no practice questions, λ = 0. This follows C3's order: practice questions first, then the syllabus. The alternative, mixing them into the prior inside κ, needs a mixing weight that has no source. The choice is a judgement call, open for review in [#617](https://github.com/Mosaic-Labs-Dev/vanilla/issues/617).

## 5. How much past papers move the prior (κ, B12, threshold)

**Leaving Certificate predictability study** ([GitHub project](https://github.com/Aijcoder/leaving-cert-predictability), undated, not peer reviewed). 74 Irish Leaving Certificate higher-level papers (Physics 2002–2026, Maths 2012–2026), 3,549 parts with marks, labelled against frozen syllabus codebooks by a language model (3,546 valid; 0.91–0.99 weight overlap on a relabelled 10% sample; no human check). Revising half the topics chosen by past frequency covered on average 86% of a Physics paper against 76% for random topics, and 71% against 58% in Maths; timing or rotation rules added 0.6 points (not significant) and 0.0. Maths has only 8 test sittings and is exploratory. **Moderate** support that frequency in past papers beats an equal prior and that "due" rules do not help; **none** for the size of κ, because each test sitting there was predicted from many earlier papers.

Nothing found sets κ for 1 or 2 papers. Our own backtest (§7) is consistent with κ = 1 but cannot tell κ from 0.5 to 2 apart. Keep **κ = 1 paper (guess)** and **B12 = 0.5 (guess)**. A rolling-origin backtest needs at least one earlier paper per fold; with 3 papers there are two folds, with 2 only one, which cannot rank more than a couple of κ values. Keep the **3-paper threshold** as team judgement ([B28](../parameters.md#b28)).

## 6. Splitting a topic's marks among items

Tagged items take their share of each part by [C36](../parameters.md#c36) (Accepted). For items in the topic that no past part tagged, ADR-0059 says "an equal slice". The alternatives (weighting by how many items depend on an item, or by lecture position) either double count [ADR-0052](../decisions/0052-prerequisites-carry-value.md)'s prerequisite credit or have no source. Recommend spreading the topic's prior mass **equally over all its items**, tagged or not ([B29](../parameters.md#b29)), team judgement. This is the same Dirichlet update at item level, with the prior split equally among a topic's n_k items. An item i in topic k gets

share_i = (κ·m_k/n_k + λ·q_i + Σ_p w_p·marks_p,i) ÷ (κ + λ + Σ_p w_p·total_p)

where marks_p,i is item i's share of paper p by C36 (a fraction of that paper's full marks) and q_i its share of the mapped practice marks. Summed over the topic's items, this gives share_k from §4.

Giving the prior mass only to items no part has tagged (the earlier ADR-0059 and B29 wording) fails two ways. An item's share can drop when it is first tagged with a small part. For example, take κ = 1, two topics and five items in the topic, so 0.1 each. One paper puts 0.02 of its marks on item X and nothing else in the topic. X falls to 0.01, while the other four rise to 0.0625. And once every item in a topic is tagged, the prior mass goes to nobody, so the shares no longer sum to 1. Both rules are listed in [#617](https://github.com/Mosaic-Labs-Dev/vanilla/issues/617).

**With 0 papers**, every item gets (κ·m_k/n_k + λ·q_i) ÷ (κ + λ). With no practice questions either, that is (1/K) ÷ n_k.

**Parts tagged to no item ("none: gap").** [`itemSharesFrom`](../../packages/core/src/extraction/past-papers.ts) gives a gap part's marks to nobody. They are dropped from both sides of the update: marks_p,k counts only mapped parts, and total_p is the paper's **mapped** marks, not 1. So a paper with 40% gap marks counts as 0.6 of a paper, and topic shares still sum to 1. This treats gap marks as spread like the mapped ones. That assumption is weakest when the gaps come from material that was never extracted. In Electronics B, gaps were 40% and 65% of the 2024 and 2023 papers when only lectures 3 to 5 had been extracted, and 0 to 6% once all 15 lecture files were. A gap rate this high is a sign to extract the missing material, not to trust the weights. Testing the rule is part of [#616](https://github.com/Mosaic-Labs-Dev/vanilla/issues/616).

## 7. How to compare options, and a first backtest

Use two measures for every comparison, each computed on a held-out paper predicted only from earlier ones:

- **Covered marks at half the topics:** share of the held-out paper's marks in the top half of topics by predicted share (the Leaving Cert measure, so results are comparable).
- **Log-likelihood of the held-out topic marks** under the predicted shares (a proper score, so it rewards calibrated shares, not just the ranking).

**Labour economics** has two extracted papers (2025, 2026). Both are choice papers ("answer 2 of 3", out of scope, [#336](https://github.com/Mosaic-Labs-Dev/vanilla/issues/336)), and most of their parts are tagged to no extracted item because only 4 of 8 syllabus topics have been extracted. No result is reported for it.

**Electronics B backtest.** The full extraction run (15 lecture files, 521 items after merging, inferred syllabus of K = 12 topics) has 6 text past papers, none with choice sections. 45 of 46 parts are tagged, and one part (6% of one paper) is a gap. Papers were ordered by the academic year in their file names (2020/21 to the latest). Each of the last five was predicted from all earlier ones. Gap marks were dropped as in §6, and there are no practice questions (λ = 0).

| Option | Covered marks at half the topics (mean of 5 folds) | Log-likelihood per mark (mean) | Worst fold log-likelihood |
|---|---|---|---|
| Equal prior only | 0.50 | −2.49 | −2.49 |
| κ = 4 | 0.80 | −2.25 | −2.42 |
| κ = 2 | 0.80 | −2.20 | −2.41 |
| **κ = 1** | 0.80 | **−2.18** | −2.43 |
| κ = 0.5 | 0.80 | −2.19 | −2.50 |
| κ = 0.25 | 0.80 | −2.22 | −2.63 |
| Frequency only (κ = 0) | 0.80 | −∞ | −∞ |

What it shows:

- **Past-paper frequency beats the equal prior** on every fold for both measures. Per-fold covered marks were 0.64, 1.0, 0.83, 0.63 and 0.90 against 0.50.
- **The prior is needed.** Frequency alone gives a topic that first appears on the next paper a share of exactly zero, so the log-likelihood of that paper is −∞. That happened on two of the five folds. (Any finite figure for κ = 0 depends on an arbitrary floor on the share, so none is reported.)
- **Covered marks cannot tell κ values apart**: any κ > 0 keeps the frequency ranking. Log-likelihood is flat from κ = 0.5 to 2 (−2.18 to −2.20), with κ = 1 best by 0.01. This is consistent with κ = 1 but does not fit it.

Limits: one course, one exam setter, labels by a language model with no hand check, an inferred syllabus, and only 5 folds. The syllabus and format are assumed unchanged across the six papers, so B12 is not tested. One topic comes from a "model paper" lecture, which may echo recent papers. Evidence: **weak** (our own data, small).

## Recommendation summary

| Piece | Recommendation | Basis |
|---|---|---|
| Paper total | Not needed; shares of 1 | Scale invariance of score and stop rule (code) |
| Prior unit | Equal over `SyllabusTopic`s | Only extractable unit |
| Lecture-time nudge | None (size 0) | Cited evidence is about achievement, not coverage; without a syllabus the topics are built from lectures already |
| Practice questions | λ = 0.5 paper's worth of counts on top of the prior, guess | No source; placement in [#617](https://github.com/Mosaic-Labs-Dev/vanilla/issues/617) |
| κ, B12 | 1 paper, 0.5, guesses | Electronics B backtest consistent with κ = 1, flat from 0.5 to 2; nothing for B12 |
| Fit threshold | 3 papers | Two backtest folds; judgement |
| Prior mass within a topic | Equal over all the topic's items | Item-level Dirichlet; avoids double counting ADR-0052; judgement ([#617](https://github.com/Mosaic-Labs-Dev/vanilla/issues/617)) |
| Gap parts | Dropped; the paper counts only its mapped marks | Keeps shares summing to 1; assumes gaps are spread like mapped marks |

Confidence is **low** for every value. The "no paper total" point is established by the code, and "frequency with a prior beats an equal prior" has weak support from one course of our own and moderate support from the Leaving Cert study. Backtests on more courses with three or more non-choice papers, practice questions and a syllabus are the next step ([#616](https://github.com/Mosaic-Labs-Dev/vanilla/issues/616)).

## Sources

- *Opportunity to learn, instructional alignment and test preparation: a research review*, read from the [PDF](https://www.nko.nl/sites/nro/files/migrate/Opportunity-to-learn-instructional-alignment-and-test-preparation-a-research-review.pdf), pp. 28–41; the first 100,000 characters were read, the rest was not. Authorship of the review is **unverified**; the Schmidt et al. (2001) summary is as the review reports it.
- Leaving Certificate predictability project, read from its [README](https://github.com/Aijcoder/leaving-cert-predictability): anonymous, not peer reviewed, **unverified**.
- Electronics B extraction run (own data, not in the repository): 6 past papers and an inferred syllabus, backtest as described in §7.
