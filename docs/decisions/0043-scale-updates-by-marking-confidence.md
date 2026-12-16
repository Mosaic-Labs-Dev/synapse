# ADR-0043: Scale each update by how confident the marking is

- **Status:** Proposed (pending human review in [#242](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242))
- **Date:** 2025-12-15, revised 2026-12-16
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C29](../parameters.md#c29)

## Context

A correct total can hide mistakes on [individual items](0039-per-item-marking.md). The [marking result](0074-marking-result.md) carries a confidence fraction for each part. Its range alone tells us little about the chance of agreement with a human. In a [public score comparison](../research/164-marking-agreement.md), two models agreed on 1,467 criteria and differed from the original examiner on 511 of those.

## Decision (proposed)

Keep the goal of giving an uncertain free-text judgement less influence. **Leave the weight unset** until two separate checks support it.

1. For a discrete rubric, ask the marker for its estimated probability that a blinded human will award the same score on this part. Compare that forecast with actual agreement on later, unseen questions against a baseline from [the same learner's earlier reviewed work](0006-per-student-data-only.md). For continuous credit without a defined increment, report score error and leave exact-match calibration open.
2. Test whether varying the influence of a mark improves predictions of later, independently checked answers. Compare with full updates and deferring uncertain marks. Preserve the [score earned](0071-ability-update-moment-matching.md). Reducing that score would penalise the learner for the grader's uncertainty.

Keep full marking weight for a deterministic multiple-choice check against a verified key. The [guessing floor](0010-student-model-irt.md) and [learner response time](0014-confidence-signals.md) concern how informative the answer is about the learner.

## Alternatives considered

- Treat all free-text marks as certain. This gives a grading error the same influence as a reliable mark.
- Require several graders. An extra model call costs time and agreement can still miss the examiner's score. Compare this option in evaluation before making it mandatory.

## Consequences

The [test protocol](../research/164-marking-agreement.md#how-to-test-confidence-in-synapse) requires independent marks and enough data to check transfer to new questions. Until then the supplied confidence remains unverified. No threshold, fallback multiplier or change to the [ability update](../../packages/core/src/model/irt.ts) follows from this proposal. [#242](https://github.com/Mosaic-Labs-Dev/vanilla/issues/242) records the alternatives and rollback.

## Sources

- [Public score comparison, sources and limitations](../research/164-marking-agreement.md#source-assessment) for [#164](https://github.com/Mosaic-Labs-Dev/vanilla/issues/164).
- [Deng et al. (2025)](https://arxiv.org/abs/2601.08843v1) for consensus-based deferral. [Ferrer et al. (2026)](https://arxiv.org/abs/2603.29559v1) for the comparison with stated confidence. Both are preprints. The evaluation design is a proposal.
