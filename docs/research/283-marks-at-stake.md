# Marks at stake per item before there are enough past papers

**Proposed research for [#283](https://github.com/Mosaic-Labs-Dev/vanilla/issues/283), 2026-12-16.** The selector multiplies each item's `marks` by the change in its exam-day chance ([score.ts](../../packages/core/src/selector/score.ts), [ADR-0003](../decisions/0003-objective-exam-marks-per-minute.md)). [ADR-0059](../decisions/0059-topic-weights-bayesian-update.md) (Proposed) sets topic shares from a syllabus prior updated by past papers, then splits a topic's marks among its items. This note checks the evidence behind the open pieces and recommends a method for 0, 1 and 2 papers so [#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61) does not need a placeholder.

**Short answer.** Use shares of 1 (no paper total), spread the prior **equally over `SyllabusTopic`s**, and drop the lecture-time nudge: the only source cited for it measures student achievement, not what exams cover, and with no syllabus the topics already are lectures. Keep κ = 1 paper and the 3-paper fitting threshold as labelled guesses. Split a topic's marks equally among untagged items. No backtest on our two courses is reported, because neither has enough usable papers.

## 1. Is a paper total needed?

No, within one course. Every `marks` value enters the score as a multiplier ([score.ts](../../packages/core/src/selector/score.ts), lines with `item.marks` and `dependent.marks`). The worth of a minute is the score of the last candidate that fits the time left, and the stop rule compares the best score with it ([pacing.ts](../../packages/core/src/selector/pacing.ts), `worthOfAMinute`, `shouldStop`), so scaling all marks by a constant changes no pick and no stop. Shares that sum to 1, as [past-papers.ts](../../packages/core/src/extraction/past-papers.ts) already produces, are enough. Several exams with different importance ([#175](https://github.com/Mosaic-Labs-Dev/vanilla/issues/175)) would need a per-exam scale; that is that issue's question.

## 2. The unit of the equal prior

ADR-0059 says "equal shares across the syllabus's learning outcomes", but [`SyllabusTopic`](../../packages/core/src/extraction/syllabus.ts) has topics and the lectures that cover them, no learning outcomes. The extractable unit is the **topic**: equal prior share 1/K over the K topics on the current syllabus. Without a syllabus, [`inferSyllabus`](../../packages/core/src/extraction/emergent-syllabus.ts) makes one topic per lecture, so equal topic shares already equal lecture shares.

## 3. The lecture-time nudge

ADR-0059 and [C18](../parameters.md#c18) justify a light nudge with an [opportunity-to-learn review](https://www.nko.nl/sites/nro/files/migrate/Opportunity-to-learn-instructional-alignment-and-test-preparation-a-research-review.pdf) citing Schmidt et al. (2001, *Why Schools Matter*, Jossey-Bass). Checked here: that study's outcome is **achievement gains on TIMSS items**, not how much of a test covers a topic. Textbook space related positively to gains; instructional time was only marginally significant in mathematics once other indicators were controlled, and significant in 2 of 30 countries without controls (review, pp. 37–41). The review's pooled opportunity-to-learn effect is about d = 0.44 on achievement (p. 29). None of this says lecture time predicts exam coverage.

So the nudge has **no source** for its intended use, there are no lecture durations in the extracted data, and in the no-syllabus case it would count the lecture structure twice. Recommendation: **no nudge** (size 0) until a backtest on real papers shows it helps. This does not reorder the accepted C3 method: lecture emphasis stays the last source, and it enters through the topic structure when there is no syllabus.

## 4. Practice and supervision questions

C18's "about half a paper's worth" has no source. Practice sheets are written by the same teachers as the exam, so they are plausibly informative, but no study measuring their agreement with later papers was found. Keep it as a labelled guess (**unverified**) and include it in any backtest.

## 5. How much past papers move the prior (κ, B12, threshold)

**Leaving Certificate predictability study** ([GitHub project](https://github.com/Aijcoder/leaving-cert-predictability), undated, not peer reviewed). 74 Irish Leaving Certificate higher-level papers (Physics 2002–2026, Maths 2012–2026), 3,549 parts with marks, labelled against frozen syllabus codebooks by a language model (3,546 valid; 0.91–0.99 weight overlap on a relabelled 10% sample; no human check). Revising half the topics chosen by past frequency covered on average 86% of a Physics paper against 76% for random topics, and 71% against 58% in Maths; timing or rotation rules added 0.6 points (not significant) and 0.0. Maths has only 8 test sittings and is exploratory. **Moderate** support that frequency in past papers beats an equal prior and that "due" rules do not help; **none** for the size of κ, because each test sitting there was predicted from many earlier papers.

Nothing found sets κ for 1 or 2 papers. Keep **κ = 1 paper (guess)** and **B12 = 0.5 (guess)**. A rolling-origin backtest needs at least one earlier paper per fold; with 3 papers there are two folds, with 2 only one, which cannot rank more than a couple of κ values. Keep the **3-paper threshold** as team judgement ([B28](../parameters.md#b28)).

## 6. Splitting a topic's marks among items

Tagged items take their share of each part by [C36](../parameters.md#c36) (Accepted). For items in the topic that no past part tagged, ADR-0059 says "an equal slice". The alternatives (weighting by how many items depend on an item, or by lecture position) either double count [ADR-0052](../decisions/0052-prerequisites-carry-value.md)'s prerequisite credit or have no source. Recommend the **equal slice of the topic's prior mass** ([B29](../parameters.md#b29)), team judgement.

With 0 papers, every item gets (1/K) ÷ (items in its topic). With papers, a topic's share follows ADR-0059's update; the part of it backed by tagged parts goes to those items by C36, and the prior part κ·m_k/(κ + papers) is split equally among all the topic's items.

## 7. How to compare options (when data exists)

Use two measures for every comparison, each computed on a held-out paper predicted only from earlier ones:

- **Covered marks at half the topics:** share of the held-out paper's marks in the top half of topics by predicted share (the Leaving Cert measure, so results are comparable).
- **Log-likelihood of the held-out topic marks** under the predicted shares (a proper score, so it rewards calibrated shares, not just the ranking).

**Why no result on our courses.** Labour economics has two extracted papers (2025, 2026); both are choice papers ("answer 2 of 3", out of scope, [#336](https://github.com/Mosaic-Labs-Dev/vanilla/issues/336)) and most of their parts are tagged to no extracted item because only 4 of 8 syllabus topics have been extracted. Electronics B has two papers with text and no syllabus. One fold with most marks unmapped cannot separate the options, so nothing is reported.

## Recommendation summary

| Piece | Recommendation | Basis |
|---|---|---|
| Paper total | Not needed; shares of 1 | Scale invariance of score and stop rule (code) |
| Prior unit | Equal over `SyllabusTopic`s | Only extractable unit |
| Lecture-time nudge | None (size 0) | Cited evidence is about achievement, not coverage; double counts without a syllabus |
| Practice questions | Half a paper's worth, guess | No source |
| κ, B12 | 1 paper, 0.5, guesses | No source for few papers |
| Fit threshold | 3 papers | Two backtest folds; judgement |
| Untagged items | Equal slice of the topic's prior mass | Avoids double counting ADR-0052; judgement |

Confidence is **low** for every value; only the "no paper total" point is established, and that by the code rather than by data. A backtest on courses with three or more non-choice papers is the next step.

## Sources

- *Opportunity to learn, instructional alignment and test preparation: a research review*, read from the [PDF](https://www.nko.nl/sites/nro/files/migrate/Opportunity-to-learn-instructional-alignment-and-test-preparation-a-research-review.pdf), pp. 29–41; the first 100,000 characters were read, the rest was not. Authorship of the review is **unverified**; the Schmidt et al. (2001) summary is as the review reports it.
- Leaving Certificate predictability project, read from its [README](https://github.com/Aijcoder/leaving-cert-predictability): anonymous, not peer reviewed, **unverified**.
