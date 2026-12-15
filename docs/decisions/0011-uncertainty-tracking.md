# ADR-0011: Track uncertainty: store a mean and an uncertainty per ability

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B1](../parameters.md#b1), [B2](../parameters.md#b2), [B6](../parameters.md#b6), [C17](../parameters.md#c17)

## Context

The IRT model ([ADR-0010](0010-student-model-irt.md)) updates ability after each answer. A plain Elo-style update tracks only a best guess, so it can't say "we don't know this item yet" versus "we've tested this many times". Placement ([ADR-0012](0012-placement-diagnostic.md)) and imported context ([ADR-0013](0013-imported-context-weak-prior.md)) both need that difference.

## Decision (proposed)

Store **two numbers per ability: the estimate and how unsure we are about it.** Update both after each answer, in a Bayesian way. This is the same idea as the Glicko rating system in chess, which adds a "rating deviation" to Elo.

- **Untested items start with high uncertainty**, so the first answer moves them a lot. Well-tested items barely move.
- **Placement has a target**: ask about the items, or chains of items, where uncertainty is highest.
- **Weak evidence** (imported chat history, prerequisite priors) comes in as "probably this level, but unsure".
- **FSRS adds uncertainty back over time** as memories fade.
- **Starting values are re-tuned per student** once they have a few dozen answers, using empirical Bayes ([B1](../parameters.md#b1), [B2](../parameters.md#b2)).

## Alternatives considered

- **Point estimate only (Elo):** simpler, but no way to target placement or weight weak evidence.
- **Full Bayesian sampling (MCMC):** exact, but too slow to run after every answer.

## Consequences

- Twice the state per item, and the update maths must be tested.
- How fast FSRS adds uncertainty back, and how it maps onto IRT ability, is not yet designed.

## Open questions

- Exact update rule (Glicko-style closed form, or a Gaussian approximation such as a Kalman-style filter).
- How many answers count as "enough" to re-tune the defaults.

## Sources

- Glickman (1999). Parameter estimation in large dynamic paired comparison experiments. *Journal of the Royal Statistical Society, Series C*, 48(3), 377–394. https://doi.org/10.1111/1467-9876.00159
- Efron & Morris (1975). Data analysis using Stein's estimator and its generalizations. *Journal of the American Statistical Association*, 70(350), 311–319. https://doi.org/10.1080/01621459.1975.10479864
- Casella (1985). An introduction to empirical Bayes data analysis. *The American Statistician*, 39(2), 83–87. https://doi.org/10.1080/00031305.1985.10479400
- FSRS (Free Spaced Repetition Scheduler), reference implementation `py-fsrs` v6.3.4: https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py
- Ye, Su & Cao (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. *KDD 2022*, 4381–4390. https://doi.org/10.1145/3534678.3539081 (research behind FSRS; not the FSRS specification itself)
