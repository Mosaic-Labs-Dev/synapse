# ADR-0055: Test selection rules on simulated students before shipping them

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C37](../parameters.md#c37), [C41](../parameters.md#c41)

## Context

[ADR-0051](0051-score-by-change-in-exam-day-marks.md) to [ADR-0054](0054-worth-of-a-minute-and-stop-rule.md) propose how the selector scores and stops. Each rests on a student model that may be wrong. A rule that looks best under the model it was designed with can lose when that model is wrong. Real students can't be used to compare rules quickly, and we don't pool data across students ([ADR-0006](0006-per-student-data-only.md)).

## Decision (proposed)

- **We will build a simulated student** with FSRS forgetting, IRT abilities, AND/OR prerequisites, and a simple fatigue and quit model.
- **We will run several student models ([C41](../parameters.md#c41))**: at least a fast forgetter, a slow forgetter and one with weak prerequisites, plus one whose rules deliberately differ from what the selector assumes.
- **Rules compared** at the same exam date and the same study minutes:
  - mark weight × mastery gain ÷ time;
  - FSRS "most overdue first";
  - random among items whose prerequisites are likely known;
  - [ADR-0051](0051-score-by-change-in-exam-day-marks.md) version 0 and version 1 ([C37](../parameters.md#c37)).
- **Scenarios:** exam in 3 days, 3 weeks and 3 months.
- **Measures:** simulated exam marks (the objective); minutes to reach a target mark; share of sessions ending on a correct answer. Recall 30 days after the exam is **reported but not optimised**, so we can see what each rule costs in later forgetting.
- **A rule ships only if it beats the current rule under every student model,** not just on average.

## Alternatives considered

- **Ship and compare on real students:** slow, and each student sees only one rule.
- **Simulate with one student model:** tends to confirm the model's own assumptions.

## Consequences

- The simulator is real work, but it is reused for every later selector change and for tuning guesses such as [C21](../parameters.md#c21).
- It also tests the double-counting risk raised in [ADR-0052](0052-prerequisites-carry-value.md).
- Simulated results show which rule is more robust, not how much real students gain. Real use still decides ([ADR-0029](0029-iterate-from-thin-loop.md)).

## Sources

- Doroudi, Aleven & Brunskill (2019). Where's the reward? A review of reinforcement learning for instructional sequencing. *International Journal of Artificial Intelligence in Education*. https://doi.org/10.1007/s40593-019-00187-x (recommends offline evaluation that doesn't depend heavily on one student model)
- Doroudi (2019). PhD thesis, Carnegie Mellon University, CMU-CS-19-110. https://www.csd.cmu.edu/sites/default/files/phd-thesis/CMU-CS-19-110.pdf (a wrong student model can mislead sequencing decisions; evaluate policies across several models).
- The choice of student models, scenarios and the "beat it under every model" rule: team judgement, no source.
