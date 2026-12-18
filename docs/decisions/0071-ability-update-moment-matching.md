# ADR-0071: Update ability by exact Bayes, kept as a mean and an uncertainty

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B1](../parameters.md#b1), [C13](../parameters.md#c13), [C69](../parameters.md#c69)

## Context

[ADR-0011](0011-uncertainty-tracking.md) keeps two numbers per ability, an estimate and its uncertainty, and updates both after each answer "in a Bayesian way", but leaves the update rule open. The selector ([ADR-0051](0051-score-by-change-in-exam-day-marks.md), [ADR-0053](0053-pick-by-sampling-uncertainty.md)) and the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) need a concrete rule. The model is the 3PL from [ADR-0010](0010-student-model-irt.md): chance correct = guessing floor + (1 − floor) × logistic(discrimination × (ability − difficulty)).

## Decision

- **We will compute the exact posterior after each answer and keep its mean and standard deviation.** The prior is normal with the stored mean and uncertainty. We multiply it by the answer's likelihood on a fixed grid of 81 points from −6 to +6 standard deviations, then store the posterior's mean and standard deviation. This is moment matching (assumed-density filtering), the method behind TrueSkill, and the same idea as Glicko's rating deviation.
- **The guessing floor ([A1](../parameters.md#a1)) is in the likelihood**, so a correct multiple-choice answer moves ability less than a correct free-text answer.
- **Partial credit ([C69](../parameters.md#c69)), proposed (pending human review in [#319](https://github.com/Mosaic-Labs-Dev/vanilla/issues/319)).** Keep one factor p^s × (1 − p)^(1 − s) per [rubric part](0039-per-item-marking.md) with earned share s. The exact Bernoulli likelihood applies to binary outcomes. For fractional scores the [factor is a quasi-likelihood](../research/289-partial-credit.md). The grid approximates moments under this weighting. Its strength and uncertainty calibration remain **unverified**. Check later same-item forecasts before treating mark weights as trial counts or scaling by [marking confidence](0043-scale-updates-by-marking-confidence.md).
- **Starting values:** every item starts at 0 ([A9](../parameters.md#a9)) with uncertainty 1.5 logits ([B1](../parameters.md#b1), a guess); discrimination is fixed at 1.0 ([C13](../parameters.md#c13), a guess). The simulator tunes both.
- **This is belief only.** Learning from the question (the δ step, [B9](../parameters.md#b9)) is a separate step, as [ADR-0051](0051-score-by-change-in-exam-day-marks.md) requires.
- **Open:** the topic layer ([B2](../parameters.md#b2)) and sharing along prerequisite edges ([C1](../parameters.md#c1)) are left to issue #59.

## Alternatives considered

- **Glicko-style closed-form step:** a one-step approximation around the current estimate. Cheap, but it is less accurate when uncertainty is wide, which is exactly the cold-start case ([ADR-0057](0057-cold-start-average-wide-uncertainty.md)), and the guessing floor makes the algebra messy.
- **Keep the full grid posterior per item:** exact, but 81 numbers per item instead of two, and ADR-0011 already chose two numbers.
- **Elo:** no uncertainty, which ADR-0011 rejects.

## Consequences

- **B1 is proposed (pending human review in [#332](https://github.com/Mosaic-Labs-Dev/vanilla/issues/332)).** Keep 1.5 logits at C13 = 1 as an **unverified** comparator before topic sharing. The [sensitivity study](../research/286-initial-uncertainty.md) finds different minima under different simulated assumptions. Calibration requires later answers from the same student. Revisit the width when the topic layer changes what the prior must cover. The refit threshold [C17](../parameters.md#c17) remains unset.
- One rule handles multiple choice, free text and partial credit.
- Cheap: 81 likelihood evaluations per answer, and the same grid gives the expected chance correct over our uncertainty, which the selector needs.
- The grid ignores the 0.0000002% of prior mass beyond 6 standard deviations, which is negligible.

## Sources

- Glickman, M. E. (1999). Parameter estimation in large dynamic paired comparison experiments. *Journal of the Royal Statistical Society C*, 48(3), 377–394. https://doi.org/10.1111/1467-9876.00159
- Herbrich, R., Minka, T., & Graepel, T. (2007). TrueSkill: A Bayesian skill rating system. *NeurIPS 19*. https://papers.nips.cc/paper/3079-trueskilltm-a-bayesian-skill-rating-system
- Minka, T. P. (2001). *A family of algorithms for approximate Bayesian inference* (PhD thesis, MIT), on assumed-density filtering. https://tminka.github.io/papers/ep/minka-thesis.pdf
- Lord, F. M. (1980). *Applications of item response theory to practical testing problems*. Erlbaum (3PL guessing parameter).
- Grid size, B1 = 1.5 and the partial-credit rule are team judgement.
- C13 = 1.0 remains an **unverified** common baseline for updates and selection, proposed (pending human review in [#327](https://github.com/Mosaic-Labs-Dev/vanilla/issues/327)). The [scale and sensitivity study](../research/287-discrimination.md) compares tutor settings with fixed hidden slopes and exam scoring. Transferring a published slope requires matching both the logistic multiplier and the ability units.
