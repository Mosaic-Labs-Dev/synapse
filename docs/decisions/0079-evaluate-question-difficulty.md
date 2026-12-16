# ADR-0079: Test a learner-specific correction to generated question difficulty

- **Status:** Proposed (pending human review in [#223](https://github.com/Mosaic-Labs-Dev/vanilla/issues/223))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C4](../parameters.md#c4)

## Context

[ADR-0010](0010-student-model-irt.md) starts each generated question with an LLM difficulty estimate. [The selector](../../packages/core/src/selector/score.ts) needs a separate reference for a typical exam question before generation. [The evidence review](../research/155-question-difficulty.md) found some support for ordering questions, with uncertain calibration and transfer. A learner's answer depends on the gap between ability and difficulty in the [IRT model](../../packages/core/src/model/irt.ts). A single answer cannot identify both independently.

## Decision

We will test a correction to the generated question estimate using only [one learner's own history](0006-per-student-data-only.md). Compare the unmodified C4 forecast against a format-specific offset fitted on earlier attempts. Evaluate both on the same later, unassisted questions with the same pre-answer learner state. Keep the exam reference and the production estimate unchanged during evaluation. Retain the baseline if evidence is sparse or inconclusive. The [comparison protocol](../research/155-question-difficulty.md#proposed-comparison) leaves adoption criteria open for human review.

## Alternatives considered

- Keep only the baseline and hand checks. This is cheaper but leaves recurring errors in predicted success untested.
- Treat every wrong answer as evidence that the question was harder. This can mistake a gap in knowledge or a lapse in recall for a difficulty error.
- Substitute a rank for a logit estimate. A common shift of all difficulties preserves rank while changing predicted success.

## Consequences

This proposal adds no runtime parameter or change to marking. A fitted correction could capture changes in ability, forgetting, selection or marking. Before adoption, check calibration on later attempts and test the effect on exam marks at matched study time under [ADR-0055](0055-simulate-before-shipping-selection-rules.md).

## Sources

- Kolesnikova et al. (2026), [Estimating Item Difficulty with Large Language Models as Experts](https://arxiv.org/abs/2605.18562v1), and Brant et al. (2026), [Estimating Exam Item Difficulty with LLMs](https://arxiv.org/abs/2602.06631v1). See [#155 research](../research/155-question-difficulty.md#sources-and-limits) for citations, counterevidence, access limits and the simulation audit.
- Testing an additive offset is team judgement, **unverified**. No learner-level benefit is assumed.
