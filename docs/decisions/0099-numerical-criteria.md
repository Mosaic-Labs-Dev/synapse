# ADR-0099: Specify numerical credit, precision and units per rubric part

- **Status:** Proposed (pending human review in [#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344))
- **Date:** 2026-12-16
- **Deciders:** Pending review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C71](../parameters.md#c71)

## Context

[ADR-0039](0039-per-item-marking.md) requires a rubric part for each item. [QuestionSpec](../../packages/core/src/queue/types.ts) currently covers text and single choice. [#156](https://github.com/Mosaic-Labs-Dev/vanilla/issues/156) needs a way to describe numerical answers before [#161](https://github.com/Mosaic-Labs-Dev/vanilla/issues/161) can mark them. A correct quantity can still miss a unit or precision requirement.

## Decision

We will require each automatically marked part to identify its source or derivation, the permitted values, any rules about written precision and units, and how these affect credit. Preserve the original answer alongside any conversion. Keep method marks and caps explicit.

Use documented bounds as written. When rounding is the task, apply the stated rule to the unrounded reference. Use equality only for a justified exact target. A new practice task can specify its own checkable instruction.

If missing or conflicting evidence could change the award, the proposed fallback under [#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344) depends on when the gap appears.

- **Before presenting a question**, regenerate it with supported criteria.
- **After submission**, keep the original answer and the reason for deferral in the [learner’s own record](0006-per-student-data-only.md). Show the learner which rule is missing and let them continue. The learner can check the source and supply the applicable scheme. There is no external reviewer in the [local app](0068-local-and-self-hosted-only-for-now.md).
- **While any part is unresolved**, withhold the [complete result](0074-marking-result.md). Assign no score, including zero, and make no ability or memory update for any item in that attempt, even if its award is clear. The [numerical marker](https://github.com/Mosaic-Labs-Dev/vanilla/issues/161) can reassess the original answer if the evidence resolves every part. Otherwise the attempt stays unmarked.

## Alternatives considered

- A universal tolerance is easy to apply. It loses asymmetric limits and cannot represent separate method marks.
- Inferring a range from displayed digits alone misses explicit allowances. Accepting every equivalent unit can also change credit.

## Consequences

The [shared core](0064-share-everything-thin-platform-adapters.md) would need to preserve the submitted notation and distinguish unresolved cases from complete [marking results](0074-marking-result.md). Automatic coverage may fall. This proposal leaves [version 1](0080-question-spec.md) and all runtime settings unchanged.

## Sources

- [Scheme comparisons and full citations](../research/328-numerical-criteria.md), including GATE DA 2024 Q64–65, IPhO 2025 Q1–3 and the STACK and HELM tests.
- The fallback is team judgement, **unverified**. [#416](https://github.com/Mosaic-Labs-Dev/vanilla/issues/416) tracks the independent comparison of awards, errors and lost coverage on unseen papers. [#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344) records the decision and rollback options.
