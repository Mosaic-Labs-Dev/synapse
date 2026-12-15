# ADR-0056: With several exams, expected marks add up across them

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C45](../parameters.md#c45)

## Context

The objective is expected exam-day marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), written for one exam on one date. Students often sit several exams, some of which test the same items.

## Decision

An item's value is the sum over the student's exams:

value of item i = Σ over exams e of v_e × w_i,e × P_i(correct on exam e's date)

- **w_i,e** is the item's marks in exam e, from that exam's own weights ([ADR-0022](0022-item-weight-formula.md)).
- **v_e** is how much exam e matters to the student ([C45](../parameters.md#c45)). It defaults to 1 for every exam, and the student can change it, for example to match each exam's share of their final grade.
- Once an exam's date has passed, its term drops out.
- Exams never compete inside the formula. They only compete for minutes, which the per-minute score already handles.

## Alternatives considered

- **Plan for the next exam only:** simple, but it ignores items that matter for a later exam and gives them no credit for shared material.
- **A separate plan per exam, with time split by hand:** asks the student to do the optimiser's job, against the zero-thinking aim ([ADR-0008](0008-architecture-map-loop-calendar.md)).

## Consequences

- An item tested in two exams earns credit from both. An item only in the nearer exam gets urgency, because a review now raises its chance on a close date.
- Each exam needs its own weights and date. Course materials must say which exam they belong to.
- Exam importance is a value choice for the student, not something the data can learn.

## Sources

- Summing across exams follows from linearity of expectation: expected total marks are the sum of expected marks per exam. Maths, no source needed.
- Worked example and derivation: [student model explainer, section 10](https://claude.ai/artifact/QEZnQfisf4c2ec6R5LSg6S).
- The default v_e = 1: team judgement, no source.
