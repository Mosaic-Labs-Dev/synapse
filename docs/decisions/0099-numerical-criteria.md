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

Use documented bounds as written. When rounding is the task, apply the stated rule to the unrounded reference. Use equality only for a justified exact target. A new practice task can specify its own checkable instruction. If missing or conflicting evidence could change the award, regenerate the question or defer the complete result for review. Never fill an unresolved part with zero.

## Alternatives considered

- A universal tolerance is easy to apply. It loses asymmetric limits and cannot represent separate method marks.
- Inferring a range from displayed digits alone misses explicit allowances. Accepting every equivalent unit can also change credit.

## Consequences

The [shared core](0064-share-everything-thin-platform-adapters.md) would need to preserve the submitted notation and distinguish unresolved cases from complete [marking results](0074-marking-result.md). Automatic coverage may fall. This proposal leaves [version 1](0080-question-spec.md) and all runtime settings unchanged.

## Sources

- [Scheme comparisons and full citations](../research/328-numerical-criteria.md), including GATE DA 2024 Q64–65, IPhO 2025 Q1–3 and the STACK and HELM tests.
- The missing-evidence policy is team judgement, **unverified** pending comparison with independently marked examples. [#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344) records the alternatives and rollback.
