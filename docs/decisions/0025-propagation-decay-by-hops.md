# ADR-0025: Propagation fades over 1 to 2 hops

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C21](../parameters.md#c21)

## Context

[ADR-0024](0024-local-background-propagation.md) limits updates to nearby items. We need to say how near.

## Decision (proposed)

An answer's effect **fades with each hop** along the map and stops after **1 to 2 hops** ([C21](../parameters.md#c21)).

## Alternatives considered

- **Direct neighbours only:** simplest, but misses chains.
- **No hop limit, fading only:** can still touch much of the graph.

## Consequences

- The fade rate is a guess and interacts with prerequisite strength ([C1](../parameters.md#c1)).

## Sources

- Team judgement, no source.
