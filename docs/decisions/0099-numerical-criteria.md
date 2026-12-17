# ADR-0099: Specify numerical credit, precision and units per rubric part

- **Status:** Accepted ([#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344#issuecomment-7824181224), 2026-12-17)
- **Date:** 2026-12-16
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C71](../parameters.md#c71), [A34](../parameters.md#a34), [A35](../parameters.md#a35)

## Context

[ADR-0039](0039-per-item-marking.md) requires a rubric part for each item. [QuestionSpec](../../packages/core/src/queue/types.ts) currently covers text and single choice. [#156](https://github.com/Mosaic-Labs-Dev/vanilla/issues/156) needs a way to describe numerical answers before [#161](https://github.com/Mosaic-Labs-Dev/vanilla/issues/161) can mark them. A correct quantity can still miss a unit or precision requirement.

## Decision

We will require each automatically marked part to identify its source or derivation, the permitted values, any rules about written precision and units, and how these affect credit. Preserve the original answer alongside any conversion. Keep method marks and caps explicit.

Use documented bounds as written. When rounding is the task, apply the stated rule to the unrounded reference. Use equality only for a justified exact target. A new practice task can specify its own checkable instruction.

Code marks a numerical answer only when every rubric part has such a rule. Otherwise code does not mark it and the answer goes to the model marker ([#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344)). If missing or conflicting evidence could still change the award, the fallback depends on when the gap appears.

- **Before presenting a question**, regenerate it with supported criteria.
- **After submission**, keep the original answer and the reason for deferral in the [learner’s own record](0006-per-student-data-only.md). Show the learner which rule is missing and let them continue. The learner can check the source and supply the applicable scheme. There is no external reviewer in the [local app](0068-local-and-self-hosted-only-for-now.md).
- **While any part is unresolved**, code withholds the [complete result](0074-marking-result.md). It assigns no score, including zero, and makes no ability or memory update for any item in that attempt, even if its award is clear. The [numerical marker](https://github.com/Mosaic-Labs-Dev/vanilla/issues/161) can reassess the original answer if the evidence resolves every part. Otherwise code leaves the whole attempt to the model marker.

### What the question spec records

A numerical question is a `free-text` question with `answerType: "numerical"`, validated by `QuestionSpec` and on its own by `NumericalQuestionSpec` ([ADR-0080](0080-question-spec.md), [#156](https://github.com/Mosaic-Labs-Dev/vanilla/issues/156)). The chat tools and SQLite stores accept it, and the stored rubric keeps each part's rule ([#750](https://github.com/Mosaic-Labs-Dev/vanilla/issues/750)). Each rubric part may carry a `numerical` rule ([`NumericalRule`](../../packages/core/src/queue/numerical.ts)). Every field is stated by the author; none has a default.

| Field | Records |
| --- | --- |
| `source` | The scheme, page and part, or the derivation for a new practice task |
| `value` | `{ equals }` for a justified exact target, or `{ min, max, includeMin, includeMax }` with bounds as written, asymmetric if the source is. Values are decimal strings in the rule's unit, compared exactly |
| `precision` | `null`, or decimal places or significant figures with `exact` or `minimum` form, checked on the written digits separately from the value |
| `unit` | `none` for a bare number, or `required` or `optional` with the unit symbol, the other units accepted with an exact factor each, and whether SI prefixes on the symbol are accepted |

There is no global tolerance field. A part without a rule is valid in the spec, but [`hasNumericalRules`](../../packages/core/src/queue/numerical.ts) then reports that code may not mark the question. A rule marks its part as a whole: a scheme that splits one part's credit (for example a cap just outside a range) needs separate items or the model marker.

### How code marks it

[`markNumerical`](../../packages/core/src/marking/numerical.ts) ([#161](https://github.com/Mosaic-Labs-Dev/vanilla/issues/161)) reads the learner's number and unit, converts by the rule's declared factors or, when the rule allows them, exact SI prefixes ([A34](../parameters.md#a34)), and compares exactly with the value or interval. Precision is read in the rule's unit; only a power-of-ten conversion keeps it readable. Each part scores 1 or 0 with marking confidence 1 ([A35](../parameters.md#a35)). It returns `not-auto-markable`, with no score, when any part has no rule, the number or unit cannot be read against the rule, or the written significant figures are ambiguous (such as `1200`). The caller then uses the model marker. `acceptSiPrefixes` suits SI unit symbols only: a symbol such as `min` could be read as a prefix on another unit.

## Alternatives considered

- A universal tolerance is easy to apply. It loses asymmetric limits and cannot represent separate method marks.
- Inferring a range from displayed digits alone misses explicit allowances. Accepting every equivalent unit can also change credit.

## Consequences

The [shared core](0064-share-everything-thin-platform-adapters.md) would need to preserve the submitted notation and distinguish unresolved cases from complete [marking results](0074-marking-result.md). Automatic coverage may fall. This proposal leaves [version 1](0080-question-spec.md) and all runtime settings unchanged.

## Sources

- [Scheme comparisons and full citations](../research/328-numerical-criteria.md), including GATE DA 2024 Q64–65, IPhO 2025 Q1–3 and the STACK and HELM tests.
- The fallback is team judgement, **unverified**. [#416](https://github.com/Mosaic-Labs-Dev/vanilla/issues/416) tracks the independent comparison of awards, errors and lost coverage on unseen papers. [#344](https://github.com/Mosaic-Labs-Dev/vanilla/issues/344) records the decision and rollback options.
