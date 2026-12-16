# ADR-0106: Check whether a format preserves the chosen skill before scoring it

- **Status:** Proposed for human review in [#303](https://github.com/Mosaic-Labs-Dev/vanilla/issues/303)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[Epic #79](https://github.com/Mosaic-Labs-Dev/vanilla/issues/79) asks for every format for any item. [ADR-0066](0066-prior-learning-gain-per-format.md) gives ten formats and gain priors. It supplies no test for whether the learner can show the same skill in each. For example, fading intermediate steps requires a solution with meaningful steps. [Research #302](../research/302-format-eligibility.md) examines all ten formats and the limits of the evidence.

## Decision proposed

Recommend option B in #303. Keep the ten formats. Require coverage for every eligible pairing, with unassessed cases and failures visible in the denominator. This proposal leaves the epic and accepted decisions unchanged pending owner review.

1. **Before scoring** in [#171](https://github.com/Mosaic-Labs-Dev/vanilla/issues/171), compare the chosen set, required work, source and available materials with the proposed task. Require an identifiable way to check each target. Include the question that follows a lesson, immediately for video ([ADR-0031](0031-rich-formats.md)). Admit supported pairings only. Record a contradiction as ineligible and insufficient evidence as unknown. A missing generator or failed render is a separate availability problem. Keep the map untyped.
2. **During generation**, retain the chosen set and a rubric part per item. Recheck the actual task against the source and validate content independently ([#154](https://github.com/Mosaic-Labs-Dev/vanilla/issues/154), [#404](https://github.com/Mosaic-Labs-Dev/vanilla/issues/404)). Apply the tag check in [ADR-0027](0027-generate-questions-from-chosen-items.md). A corrected set needs a new eligibility check and score. It cannot count as coverage of the original set.
3. **On failure**, record the stage and reason separately from retries and fallback outcomes. Try a supported, available alternative for the same target under the same checks. Where none remains, surface the gap and let selection consider other targets. A skipped item, a rendered lesson or a self-check alone provides no basis for per-part correctness under [ADR-0039](0039-per-item-marking.md).

## Alternatives considered

- **Every pair** maximises nominal coverage but may require an unrelated task.
- **Fewer formats** limits generator work but loses valid uses and changes the v1 list.
- **Fixed item types** simplify indexing but miss mixed targets and changes in available materials. Reintroducing extraction types would need a separate decision.
- **Validate only after generation** allows unexpected good solutions but can spend time and displace another candidate before any feasibility check.

## Consequences

A conservative screen can hide viable tasks, especially for poorly sourced items. Audit excluded and unknown cases as well as accepted ones, using the protocol in [#302](../research/302-format-eligibility.md). Before shipping a selector change compare coverage, time and exam outcomes under misspecified eligibility in [ADR-0055](0055-simulate-before-shipping-selection-rules.md) scenarios. No new gain, confidence cutoff or retry count is established.

**Rollback.** Declining the proposal leaves current behaviour unchanged. A later implementation should be removable at candidate construction without migrating maps, rewriting prior evidence or bypassing content checks.

## Sources

[Research note, code audit and primary sources](../research/302-format-eligibility.md). The three eligibility states and fallback policy are design judgements for #303.
