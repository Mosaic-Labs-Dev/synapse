# ADR-0017: Prerequisite links are inferred by default; links the lecturer states get a boost

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C19](../parameters.md#c19)

## Context

[ADR-0009](0009-map-prerequisite-web.md) tags each link as stated in the source or inferred by the model. We had to decide whether to trust only stated links.

## Decision

- Links the model **infers** are the default and are **not penalised**. Lecturers rarely state every link, so most links will be inferred.
- Links the lecture **states clearly** (for example "building on last week's...") get a **boost** ([C19](../parameters.md#c19)).
- All links stay correctable by the student's answers ([ADR-0009](0009-map-prerequisite-web.md)).

## Alternatives considered

- **Stated links only:** far fewer errors, but a sparse map that misses most real prerequisites.
- **Inferred links weaker than stated ones:** would penalise the majority of links for no evidence-based reason.

## Consequences

- A richer map with more errors. Hand-checking a sample of edges in testing matters more.

## Sources

- Yang, Yang et al. (2024). Graphusion. https://arxiv.org/abs/2407.10794 (LLM prerequisite links rated about 2.4 out of 3 by experts, so inferred links are useful but imperfect)
- The boost for stated links: team judgement, no source.
