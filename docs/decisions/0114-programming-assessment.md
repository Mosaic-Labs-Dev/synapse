# ADR-0114: Defer executable programming answers

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B22](../parameters.md#b22), [A12](../parameters.md#a12) and [A10](../parameters.md#a10) unchanged

## Context

[The programming marker](https://github.com/Mosaic-Labs-Dev/vanilla/issues/106) would turn test outcomes into item marks. An executable submission is outside the [current format list](0066-prior-learning-gain-per-format.md). The [objective](0003-objective-exam-marks-per-minute.md) concerns exam marks. A correct output may leave some marking criteria unobserved.

## Proposal

Keep executable answers out of the first version. Reconsider them when a course-specific marking rule, evidence for its accuracy and a way to estimate the learning gain are available.

## Evidence and trade-offs

The [exam and contest audit](../research/440-programming-assessment.md) shows both the potential for exact automated awards and the limits of a pass count. One exam allocates separate credit for a method and its demonstration. The available studies do not estimate later exam marks from a test pass fraction.

Deferral leaves a gap for courses whose exams require writing code. A narrower alternative would pilot an assessment with fully specified executable scoring. A general marker would need evidence for method credit, incomplete submissions and later learning. Resolve [scope](https://github.com/Mosaic-Labs-Dev/vanilla/issues/303), [test reliability](https://github.com/Mosaic-Labs-Dev/vanilla/issues/442) and the other dependencies of #106 separately.

If reconsidered, map evidence to each item by the published rubric, honour dependencies, and divide awarded points by that item's maximum. Withhold incomplete evidence for review before emitting a [complete result](0074-marking-result.md). Keep confidence independent of the raw fraction passed. Adding a format requires a successor to ADR-0066, learning and timing evidence, and a [versioned question representation](0080-question-spec.md).

## Withdrawal

[Review #488](https://github.com/Mosaic-Labs-Dev/vanilla/issues/488) covers the options. Retire this proposal and remove its decision index entry, the B22 evidence reference and the recommendation from the research index. Keep the audit, accepted format list, learner records and existing parameters. No live changes.
