# ADR-0057: Start every student at average, with wide uncertainty

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A9](../parameters.md#a9), [B1](../parameters.md#b1), [B2](../parameters.md#b2)

## Context

A new student has no answers. The student model keeps an ability estimate with an uncertainty for each topic and item ([ADR-0010](0010-student-model-irt.md), [ADR-0011](0011-uncertainty-tracking.md)), so it needs starting values.

## Decision

- **Every topic and item starts at 0** ([A9](../parameters.md#a9)): average, on the IRT scale.
- **With wide uncertainty** ([B1](../parameters.md#b1), [B2](../parameters.md#b2)), so the first few answers move the estimates a lot.
- **Placement asks about the most uncertain, best-connected items first** ([ADR-0012](0012-placement-diagnostic.md)). One answer on an advanced item also informs its prerequisites and its topic, so the map fills in quickly.
- **Weak hints only nudge the starting point.** Imported chat history ([ADR-0013](0013-imported-context-weak-prior.md)) and prerequisite strength shift the starting estimate a little and leave the uncertainty wide.
- **The starting widths are guesses.** The simulator ([ADR-0055](https://github.com/Mosaic-Labs-Dev/synapse/pull/20), proposed) tunes them, and once a student has enough answers they are re-fitted to that student's own spread (empirical Bayes, [C17](../parameters.md#c17)).

## Alternatives considered

- **Start from a narrow prior:** the first answers would barely move the estimates, so placement would be slow and early sessions badly pitched.
- **Start from other students' averages:** not possible, since we don't pool data ([ADR-0006](0006-per-student-data-only.md)).
- **Start from imported history as a strong prior:** exposure isn't mastery, so ADR-0013 already treats it as weak.

## Consequences

- Early predictions sit near 50%, which is honest about what we don't know.
- Thompson sampling ([ADR-0053](https://github.com/Mosaic-Labs-Dev/synapse/pull/20), proposed) will explore a lot at first, which suits placement.
- Too wide a start makes early estimates jumpy; too narrow makes them slow. That is what the simulator checks.

## Sources

- Glickman, M. (1999). Parameter estimation in large dynamic paired comparison experiments. *JRSS C* 48(3). https://doi.org/10.1111/1467-9876.00159 (new players start at the average rating with a large rating deviation, the same idea)
- Efron, B. & Morris, C. (1975). Data analysis using Stein's estimator and its generalizations. *JASA* 70(350). https://doi.org/10.1080/01621459.1975.10479864 (re-fitting the spread from the student's own estimates)
- van der Linden & Glas (eds.) (2010). *Elements of Adaptive Testing*. Springer. https://doi.org/10.1007/978-0-387-85461-8 (adaptive tests start from an average prior and target the most informative items)
- The starting widths: team judgement, **unverified**, to be tuned by simulation.
