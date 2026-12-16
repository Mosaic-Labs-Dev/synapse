# ADR-0042: Design each multiple-choice distractor around a misconception

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C82](../parameters.md#c82)

## Context

Per-item marking records misconceptions ([ADR-0039](0039-per-item-marking.md)). Multiple-choice answers carry no explanation, so a wrong pick says little unless the options are designed to.

## Decision (proposed)

Each wrong option (distractor) in a generated multiple-choice question targets a **specific misconception**. Picking it records an **observation** of that misconception against the item. It is not, by itself, a diagnosis: a misconception inferred from picks counts as recorded for the learner only under the evidence rule in [C82](../parameters.md#c82), which combines picks across distinct questions and allows for guessing and slips ([research](../research/386-misconception-distractors.md), [#618](https://github.com/Mosaic-Labs-Dev/vanilla/issues/618)). This is scoped to choice picks. As [ADR-0039](0039-per-item-marking.md) requires, the observation is recorded per item and may shape the next question or explanation for that item. Until C82 is set, picks alone do not become a learner-level misconception that drives targeting across items or teaching. A marker's finding from an explanation follows ADR-0039 unchanged. Whether this scoping fits ADR-0039 is open in [#619](https://github.com/Mosaic-Labs-Dev/vanilla/issues/619).

## Alternatives considered

- **Random plausible distractors:** easier to generate, but a wrong answer only tells us "wrong".

## Consequences

- Needs a list of likely misconceptions per item. Proposed in [#386](https://github.com/Mosaic-Labs-Dev/vanilla/issues/386), not built:
  - Candidates have a stable identity per item, shared by all its questions, so picks on different questions can be combined. Generating labels fresh with each question would break this.
  - They are stored per learner and item (ADR-0006) as rows of the `misconceptions` table ADR-0069 already plans (per item, first and last seen), not a new table, created the first time a multiple-choice question is written for the item rather than during extraction.
  - Each distractor references a candidate ID, and `answer_part_marks.misconception` stores that ID, or a marker's finding from an explanation with its source, as the observation.
  - Refinement adds candidates, and merges or retires them only by a recorded change, so earlier observations keep pointing at the same thing. Published inventories may seed candidates; pooling other learners' answers may not (ADR-0006).
- Model-proposed labels are often wrong once the candidate set is realistic in size: GPT-4 picked the right one of 100 about 40% of the time (Liu et al. 2023). They are suitable for writing distractors, not for acting on a single pick.

## Sources

- [Research note for #386](../research/386-misconception-distractors.md), including Liu et al. (2023), [arXiv:2310.02439](https://arxiv.org/abs/2310.02439), and Bao & Redish (2006), [doi:10.1103/PhysRevSTPER.2.010103](https://doi.org/10.1103/PhysRevSTPER.2.010103).

- Sadler (1998). Psychometric models of student conceptions in science: reconciling qualitative studies and distractor-driven assessment instruments. *Journal of Research in Science Teaching*, 35(3), 265–296. https://doi.org/10.1002/(SICI)1098-2736(199803)35:3<265::AID-TEA3>3.0.CO;2-P
- Gierl, Bulut, Guo & Zhang (2017). Developing, analyzing, and using distractors for multiple-choice tests in education: a comprehensive review. *Review of Educational Research*, 87(6), 1082–1116. https://doi.org/10.3102/0034654317726529
