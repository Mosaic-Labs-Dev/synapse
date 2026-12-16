# ADR-0042: Design each multiple-choice distractor around a misconception

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C74](../parameters.md#c74) (TBD)

## Context

Per-item marking records misconceptions ([ADR-0039](0039-per-item-marking.md)). Multiple-choice answers carry no explanation, so a wrong pick says little unless the options are designed to.

## Decision (proposed)

Each wrong option (distractor) in a generated multiple-choice question targets a **specific misconception**. Picking it records that misconception against the item.

## Alternatives considered

- **Random plausible distractors:** easier to generate, but a wrong answer only tells us "wrong".

## Consequences

- Needs a list of likely misconceptions per item, which the LLM proposes and the student's answers refine.
- The [option-count review](../research/385-option-count.md) leaves the target count open. The [v1 minimum](../parameters.md#a12) and the [selector’s working assumption](0072-selector-v1-working-choices.md) serve different purposes. Neither establishes how many plausible misconceptions a generated question can support.

## Sources

- Sadler (1998). Psychometric models of student conceptions in science: reconciling qualitative studies and distractor-driven assessment instruments. *Journal of Research in Science Teaching*, 35(3), 265–296. https://doi.org/10.1002/(SICI)1098-2736(199803)35:3<265::AID-TEA3>3.0.CO;2-P
- Gierl, Bulut, Guo & Zhang (2017). Developing, analyzing, and using distractors for multiple-choice tests in education: a comprehensive review. *Review of Educational Research*, 87(6), 1082–1116. https://doi.org/10.3102/0034654317726529
