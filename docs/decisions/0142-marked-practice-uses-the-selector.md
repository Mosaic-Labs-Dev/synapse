# ADR-0142: Marked practice picks items with the exam selector

- **Status:** Proposed
- **Date:** 2026-12-17
- **Deciders:** Pending human review
- **Supersedes:** The ordering rule in [ADR-0133](0133-marked-practice.md)
- **Superseded by:** None
- **Parameters:** [B7](../parameters.md#b7), [B9](../parameters.md#b9), [B22](../parameters.md#b22), [C44](../parameters.md#c44), [C62](../parameters.md#c62) and the selector settings read by `settingsFromTunables`

## Context

[ADR-0133](0133-marked-practice.md) ordered marked practice by passes, lowest estimated ability first, because the [selector](../../packages/core/src/selector/score.ts) needs marks at stake and a reference difficulty for each item. Both have defaults that follow from accepted decisions before any past paper is tagged.

## Decision proposed

Marked practice calls `pickNext` ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)) through [`pickPracticeItem`](../../packages/core/src/selector/practice-pick.ts):

- **Marks at stake:** the Dirichlet update of [ADR-0059](0059-topic-weights-bayesian-update.md): an even prior worth B11 papers plus each tagged paper's item shares saved with the course. With no papers every item has the same share. Only the ratio matters to the ranking.
- **Reference difficulty:** 0 logits, the cold-start reference of [ADR-0057](0057-cold-start-average-wide-uncertainty.md).
- **Beliefs:** rebuilt from stored practice in presentation order: the ability update of [ADR-0071](0071-ability-update-moment-matching.md), the learning step (B9, B22, C62) while an item is unlearned, and FSRS memory from the first fully right answer (C43). Feedback shows the source passage after every answer, so an attempted item counts as taught.
- **Exam date:** the learner's date when given. Without one, the end of the C44 window stands in until the rolling-window objective of [ADR-0046](0046-no-exam-date-long-term-retention.md) is built.
- Prerequisite links between sourced items come from the map. Personal speed and focus start at 1 (no adjustment).

## Consequences

The order now depends on exam marks per minute, prerequisites and forgetting, and is sampled from uncertainty, so two runs can differ. Lessons are not shown yet, so the selector's lesson cost is counted but no lesson is given. To roll back, restore the earlier `nextItem` in [practice.ts](../../packages/core/src/practice.ts); stored records are unchanged.
