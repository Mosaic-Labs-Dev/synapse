# ADR-0012: Start with a short adaptive placement diagnostic

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A1](../parameters.md#a1), [C6](../parameters.md#c6), [C16](../parameters.md#c16)

## Context

A new student has a fresh map ([ADR-0009](0009-map-prerequisite-web.md)) and no answers yet. Asking about every item would take too long; asking nothing means the first sessions are poorly pitched.

## Decision

Start with an **adaptive diagnostic** that picks each question to **learn the most about the student's web**:

- Target items with **high uncertainty** ([ADR-0011](0011-uncertainty-tracking.md)) and items that are **highly connected**, because an answer there tells us about many neighbours.
- Test **top-down**: passing a higher item raises its prerequisites' probabilities, which are still spot-checked later ([ADR-0009](0009-map-prerequisite-web.md)).
- About **10 to 15 questions** ([C6](../parameters.md#c6)), fewer when imported context gives a head start ([ADR-0013](0013-imported-context-weak-prior.md)).
- Students always attempt an answer; the pretesting effect means even a wrong attempt helps later learning ([ADR-0014](0014-confidence-signals.md)).

## Alternatives considered

- **Fixed placement test:** same questions for everyone; wastes questions on items we can already infer.
- **No placement:** pitch from defaults and learn as we go. The first sessions would be too easy or too hard.
- **ALEKS-style long assessment (up to about 30 questions):** more accurate, but a long test before any learning hurts return ([ADR-0005](0005-engagement-return-not-length.md)).

## Consequences

- Needs an information measure over the web, not just per item.
- The 10 to 15 range is a guess and should be checked against how quickly uncertainty actually falls.

## Sources

- Lord (1980), choosing the next item by maximum information at the current ability estimate. https://doi.org/10.4324/9780203056615
- van der Linden & Glas (eds.) (2010). *Elements of Adaptive Testing*. Springer. https://doi.org/10.1007/978-0-387-85461-8
- ALEKS, *A practical perspective on knowledge space theory* (assessment capped at about 30 questions; asks the item closest to 50/50): https://www.mheducation.com/content/dam/mhe/research/prek-12/essa-tier-4/aleks-practical-perspective-knowledge-space-theory.pdf
- Targeting highly connected items: team judgement, no source.
