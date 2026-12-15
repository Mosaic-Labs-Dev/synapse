# ADR-0024: Answers update nearby items only, in the background

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

An answer about one item tells us something about its neighbours on the map ([ADR-0010](0010-student-model-irt.md)). Updating the whole graph after every answer would be slow, and the student should never wait.

## Decision

- An answer updates the item **and nearby items** only, never the whole graph.
- Updates run **in the background** and never block serving the next question.

How far the update spreads is [ADR-0025](0025-propagation-decay-by-hops.md) (Proposed).

## Alternatives considered

- **Update the answered item only:** ignores what the answer says about neighbours.
- **Full-graph update after every answer:** most accurate, but too slow.

## Consequences

- The next question may be chosen before the last update finishes. That is acceptable.

## Sources

- Team judgement, no source.
