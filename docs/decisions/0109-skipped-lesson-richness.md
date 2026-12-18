# ADR-0109: Use Quick when the learner skips the lesson choice

- **Status:** Proposed (pending human review) in [#471](https://github.com/Mosaic-Labs-Dev/vanilla/issues/471)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C75](../parameters.md#c75)

## Context

[First open](https://github.com/Mosaic-Labs-Dev/vanilla/issues/122) needs a fallback when a learner skips the choice in [ADR-0033](0033-onboarding-lesson-richness.md). A new learner may have no known budget, exam date or usage history.

## Proposal

Offer Quick as an editable starting point for a missing preference. Honour an existing or explicit choice. This preserves the three choices in ADR-0033. No spending estimate or learning advantage follows from this proposal.

## Alternatives and consequences

The [evidence review](../research/378-lesson-richness.md) compares fixed choices, budget and history. Quick avoids automatically requesting optional visual material. It may also leave a useful explanation undiscovered. Show the setting and a way to change it. Never infer spending permission from skipping or use a model tier as a budget. Distinguish a default from an explicit choice when the setting is stored. Preserve required material regardless of preference.

Apply the choice before preparing optional media. Keep [per-item selection](0035-expensive-formats-where-worth-it.md) and [format priors](0066-prior-learning-gain-per-format.md) separate. This proposal changes no production behaviour.

## Withdrawal

Retire C75 and this proposal, correct the issue and index links and retain the review. If already implemented, stop applying the fallback for missing choices and return to the prior prompt path. Preserve saved preferences and dates. Never overwrite an explicit Quick choice.
