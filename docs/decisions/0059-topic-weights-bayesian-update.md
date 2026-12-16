# ADR-0059: Topic weights: a syllabus prior updated by past papers

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0022](0022-item-weight-formula.md); part of [ADR-0021](0021-item-weight-sources-year-aware.md): "recent papers count more" and "a topic appearing less and less often is a signal"; part of [ADR-0030](0030-marks-at-stake.md): "chance of appearing × marks" and the floor on the chance of appearing
- **Superseded by:** None
- **Parameters:** [A4](../parameters.md#a4), [C3](../parameters.md#c3) (formula), [B28](../parameters.md#b28), [B29](../parameters.md#b29), [C11](../parameters.md#c11) (changed), [C18](../parameters.md#c18) (changed), [C23](../parameters.md#c23) (dropped), [C10](../parameters.md#c10) (dropped), new rows [B11](../parameters.md#b11), [B12](../parameters.md#b12)

## Context

[ADR-0021](0021-item-weight-sources-year-aware.md) ranks the sources of item weight. [ADR-0022](0022-item-weight-formula.md) combined them with a formula that it said had no evidence behind it. That formula added lecture emphasis and syllabus to past-paper marks, which mixes units. It also decayed older papers and used a trend term, and neither has evidence that it predicts exams. Past-paper frequency is the one signal with evidence.

## Decision (proposed)

For each course, we will estimate each topic's share of the exam's marks, then split a topic's marks among its items.

1. **Prior from the syllabus and lectures.** Each topic on the current syllabus gets a prior share m_k: equal shares across the syllabus's topics (`SyllabusTopic`; no learning outcomes are extracted), with no lecture-time nudge until a backtest shows one helps ([research for #283](../research/283-marks-at-stake.md)). Practice and supervision questions also shape the prior, not the counts: their marks per topic, q_k, add λ papers' worth on top of it, with λ = 0.5. q_k is topic k's share of the practice marks on parts tagged to an item, renormalised so that Σ_k q_k = 1 ([C18](../parameters.md#c18), [C3](../parameters.md#c3); [#617](https://github.com/Mosaic-Labs-Dev/vanilla/issues/617)). With none, λ = 0.
2. **Past papers update it.** Each paper's marks per topic count as evidence:
   share_k = (κ × m_k + λ × q_k + Σ_p w_p × marks_p,k) ÷ (κ + λ + Σ_p w_p × total_p)
   All marks are **shares of one paper**: each paper's full marks total 1, so marks_p,k and total_p are fractions, not printed marks. κ and λ are counted on the same scale, in papers' worth. Marks on parts tagged to no item are dropped: marks_p,k counts mapped parts only, and total_p is the paper's mapped share (1 when every part is mapped) ([research for #283](../research/283-marks-at-stake.md#6-splitting-a-topics-marks-among-items)).
   This is the Dirichlet-multinomial update. κ is the prior's strength, counted in papers' worth of evidence ([B11](../parameters.md#b11)). It starts at **1 paper (a guess)** and is fitted once the student has **3 or more papers** ([B28](../parameters.md#b28)).
3. **No year-on-year decay ([C11](../parameters.md#c11) = none).** Every paper on the current syllabus and format counts fully (w_p = 1).
4. **Papers from before the current syllabus or format count less, not zero ([B12](../parameters.md#b12)).** They still show what the course tests, but questions are less likely to take the same form. The discount is a guess until it is fitted.
5. **The syllabus gate stays ([A4](../parameters.md#a4)).** A topic removed from the current syllabus gets share 0, however often it came up.
6. **No trend term.** [C23](../parameters.md#c23) is dropped.
7. **Fitting.** Once there are 3 or more papers, κ and the pre-syllabus discount are chosen by a rolling-origin backtest on the student's own papers: predict each paper from the earlier ones only, and keep the values that predict best. A decay is added only if this backtest prefers it. With fewer than 3 papers, the defaults are used, and the app says so.

A topic never seen in a paper keeps a share (κ × m_k + λ × q_k) ÷ (κ + λ + Σ_p w_p × total_p), where the sum counts the papers seen in papers' worth (below 1 for a paper with gaps or from before the syllabus). That share shrinks as more papers leave it out, but never reaches zero.

**Marks at stake are expected marks, taken straight from this model.** A topic's marks at stake = share_k × the marks on the coming paper. They are split among the topic's items by how past questions on the topic were tagged ([C36](../parameters.md#c36)), and the topic's prior mass is spread equally over all its items, tagged or not ([B29](../parameters.md#b29); [#617](https://github.com/Mosaic-Labs-Dev/vanilla/issues/617)). This is the same update at item level, so item shares sum to the topic's share. Only shares are needed: within one course a paper total scales every score equally. This replaces [ADR-0030](0030-marks-at-stake.md)'s "chance the item appears × marks if it does". The two are the same quantity, so estimating them separately counts the evidence twice. The never-zero prior share does the job of ADR-0030's floor ([C10](../parameters.md#c10), now dropped). ADR-0030's point that understanding insures against unseen questions still stands, through [ADR-0052](0052-prerequisites-carry-value.md).

## Alternatives considered

- **Keep "chance of appearing × marks" ([ADR-0030](0030-marks-at-stake.md)):** it needs a separate chance and a separate mark size, plus a guessed floor, for what is one quantity.

- **Keep [ADR-0022](0022-item-weight-formula.md)'s additive formula:** it mixes lecture time and syllabus with marks, and its numbers had no source.
- **Recency decay by year:** no evidence for or against it in exams. We start without it and let the backtest add it.
- **Drop pre-syllabus papers entirely:** throws away real evidence about what the course tests. A reduced weight keeps it while trusting it less.
- **"Due" topics, rotation or trends:** in the only backtest we found, gap and timing rules added nothing (+0.6 points, not significant, and 0.0). Teachers relying on topic cycling made many wrong predictions.

## Consequences

- Weights stay sensible with zero, one or many papers. One paper can't swamp a topic, and unexamined topics keep some weight without a separate floor.
- Topic granularity matters: if topics are too fine, every topic looks "never examined". Topics come from the map.
- Choice papers ("answer 3 of 5") are not modelled. They need their own rule.

## Sources

- Leaving Cert predictability backtest, GitHub project (undated): https://github.com/Aijcoder/leaving-cert-predictability (74 papers over 25 years, each sitting predicted from earlier ones only. Choosing half the topics by past frequency covered 86% of the Physics paper against 76% at random, and 71% against 58% in Maths. Rotation and gap rules added +0.6 points, not significant, and 0.0.) Anonymous, not peer reviewed, LLM-labelled: **unverified**.
- Ofqual (2020). *Predicting predictability*. https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/940330/6714_1_predicting_predictability_fullreport.pdf (about 25% of teachers' predicted questions were accurate. Topic cycling led to many wrong predictions; frequent topic appearance was among the factors behind accurate ones.)
- Ofqual. GCSE (9 to 1) qualification-level guidance. https://www.gov.uk/government/publications/gcse-9-to-1-qualification-level-guidance/gcse-9-to-1-qualification-level-guidance (exams must sample the specification over several series and mitigate predictability, so one paper is a sample, not a census)
- Opportunity to learn, instructional alignment and test preparation: a research review (citing Schmidt et al., 2001). https://www.nko.nl/sites/nro/files/migrate/Opportunity-to-learn-instructional-alignment-and-test-preparation-a-research-review.pdf (checked for #283: the Schmidt et al. (2001) results it reports concern **achievement gains**, not test coverage, so they give no basis for a lecture-time nudge; see [the research note](../research/283-marks-at-stake.md#3-the-lecture-time-nudge))
- Reznik (2026). Optimal power-prior discount (preprint). https://arxiv.org/pdf/2608.12159 (the best discount on older multinomial data depends on how different it is from the current setup, which supports "no decay unless the papers differ", and a discount for pre-syllabus papers). **Unverified.**
- Electronics B rolling-origin backtest (own data, 6 papers, 5 folds; [research for #283](../research/283-marks-at-stake.md#7-how-to-compare-options-and-a-first-backtest)): past-paper frequency with a prior beat the equal prior on every fold; frequency alone failed when a topic first appeared; κ from 0.5 to 2 predicted about equally well. One course, LLM-labelled: **weak**.
- The prior strength of 1 paper, the pre-syllabus discount, equal shares per syllabus topic, the practice weight and the split within a topic: team judgement, no source ([#616](https://github.com/Mosaic-Labs-Dev/vanilla/issues/616)).
